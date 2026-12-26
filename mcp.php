<?php
// Public, read-only MCP server (Streamable HTTP, stateless). It serves modules.json and nothing else.
declare(strict_types=1);

const VERSIONS = ['2025-06-18', '2025-03-26'];
const MAX_BODY = 65536;

function reply(int $status, ?array $body = null): void
{
    http_response_code($status);
    if ($body !== null) {
        header('Content-Type: application/json');
        echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    }
    exit;
}

function fail(int $status, $id, int $code, string $message): void
{
    reply($status, ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $code, 'message' => $message]]);
}

function searchModules(string $query): array
{
    $modules = json_decode((string) file_get_contents(__DIR__ . '/modules.json'), true, 512, JSON_THROW_ON_ERROR);
    $words = preg_split('/\s+/', strtolower($query), -1, PREG_SPLIT_NO_EMPTY);
    return array_values(array_filter($modules, function (array $m) use ($words): bool {
        $text = strtolower($m['name'] . ' ' . $m['summary']);
        foreach ($words as $word) {
            if (strpos($text, $word) === false) {
                return false;
            }
        }
        return true;
    }));
}

// The data is public and there are no cookies or sessions, so any origin may call this.
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id');
header('Cache-Control: no-store');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'OPTIONS') {
    reply(204);
}
if ($method !== 'POST') {
    header('Allow: POST, OPTIONS');
    fail(405, null, -32600, 'Send MCP messages with POST.');
}
$version = $_SERVER['HTTP_MCP_PROTOCOL_VERSION'] ?? null;
if ($version !== null && !in_array($version, VERSIONS, true)) {
    fail(400, null, -32600, 'Unsupported protocol version.');
}

$raw = (string) file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
if (strlen($raw) > MAX_BODY) {
    fail(413, null, -32600, 'The request is too large.');
}
$message = json_decode($raw);
if (json_last_error() !== JSON_ERROR_NONE) {
    fail(400, null, -32700, 'The request is not valid JSON.');
}
if (!is_object($message) || ($message->jsonrpc ?? null) !== '2.0' || !is_string($message->method ?? null)) {
    fail(400, null, -32600, 'Send one JSON-RPC 2.0 request.');
}
if (!property_exists($message, 'id')) {
    reply(202);
}
$id = $message->id;
if (!is_string($id) && !is_int($id)) {
    fail(400, null, -32600, 'The request id must be a string or an integer.');
}
$params = is_object($message->params ?? null) ? $message->params : new stdClass();

switch ($message->method) {
    case 'initialize':
        $asked = $params->protocolVersion ?? null;
        $result = [
            'protocolVersion' => in_array($asked, VERSIONS, true) ? $asked : VERSIONS[0],
            'capabilities' => ['tools' => new stdClass()],
            'serverInfo' => ['name' => 'eqms-modules', 'title' => 'eQMS module search', 'version' => '1.0.0'],
        ];
        break;
    case 'ping':
        $result = new stdClass();
        break;
    case 'tools/list':
        $result = ['tools' => [[
            'name' => 'search_modules',
            'title' => 'Search eQMS modules',
            'description' => 'Search the eQMS modules by keyword and return their names and summaries. An empty query returns all of them.',
            'inputSchema' => [
                'type' => 'object',
                'properties' => ['query' => ['type' => 'string', 'description' => 'Words to look for, such as "batch record"']],
            ],
            'annotations' => ['readOnlyHint' => true, 'openWorldHint' => false],
        ]]];
        break;
    case 'tools/call':
        if (($params->name ?? null) !== 'search_modules') {
            fail(200, $id, -32602, 'Unknown tool.');
        }
        $query = $params->arguments->query ?? '';
        if (!is_string($query)) {
            fail(200, $id, -32602, 'query must be a string.');
        }
        $text = json_encode(searchModules($query), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $result = ['content' => [['type' => 'text', 'text' => $text]]];
        break;
    default:
        fail(200, $id, -32601, 'Method not found.');
}
reply(200, ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result]);
