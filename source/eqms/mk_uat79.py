# UAT: audit trail review and document templates (b79)
import openpyxl, copy
OUT = '/home/claude/eqms/out/eQMS_UAT_test_cases.xlsx'
wb = openpyxl.load_workbook(OUT); ws = wb['Test cases']; last = ws.max_row
st = [copy.copy(ws.cell(row=last, column=c)._style) for c in range(1, 10)]
n = int(ws.cell(row=last, column=1).value.split('-')[1])
C = [
('Word editor', 'Write a new DMS draft in the Word editor', 'As S. Menon create an SOP draft with no file and press Write in Word editor.', 'The editor opens full screen with the sections of the effective SOP template (TPL-SOP-001), its header and footer; Page x of y and other fields are shown locked.'),
('Word editor', 'Type and format', 'Type paragraphs, make words bold, italic and underlined (buttons or Ctrl+B, I, U), set paragraphs to Heading 1 to 3, Title, List bullet and List number, insert a 2 x 2 table and type in the cells.', 'The text and formatting show as typed; Enter starts a new paragraph, Shift+Enter a new line, Backspace at the start joins paragraphs.'),
('Word editor', 'Save as a new signed file version', 'Press Save as new file version and sign.', 'The draft gets the Word file (made with: Word editor), with SHA-256, a PDF rendition, a history line naming the template and what changed, and the signature manifestation in the message.'),
('Word editor', 'The saved file is a real Word file', 'Download the file and open it in Microsoft Word.', 'It opens without repair; headings use Word heading styles, lists are Word lists, bold is Word bold, the table is a Word table; header and footer are kept.'),
('Word editor', 'Edit again: earlier file kept', 'Edit the draft file again: change a paragraph, delete a paragraph and a table row; save.', 'The history says 1 paragraph changed, 1 removed and 1 row removed; the earlier file is listed under Earlier files of this version with its SHA-256; unchanged paragraphs keep their original Word formatting.'),
('Word editor', 'Nothing to save', 'Open the editor and press Save without changing anything.', 'Refused: There are no changes to save.'),
('Word editor', 'Cancel the signature', 'Edit, press Save, then Cancel in the signature panel.', 'Nothing is saved; the editor stays open with the edits and says Not saved.'),
('Word editor', 'Close with unsaved changes', 'Edit and press Close.', 'The editor warns about unsaved changes; a second Close leaves without saving.'),
('Word editor', 'Pictures and fields are kept', 'Upload a Word file with a picture to the draft and edit another paragraph in the editor.', 'The picture paragraph is shown locked (kept unchanged); after saving the picture is still in the Word file.'),
('Word editor', 'Find and replace', 'Use Find and Replace with, then Replace all.', 'Every match in editable paragraphs is replaced and the count is shown.'),
('Word editor', 'Only the author edits a draft', 'Open the draft as K. Reddy; open an effective document.', 'No Word editor button: only the author edits a draft; an effective version is changed through a revision.'),
('Word editor', 'Edit the Word layout of a template', 'As the author open the draft template TPL-PRT-001 and press Edit the Word template; edit and save.', 'The template keeps the edited Word file with SHA-256 and history; when it is effective, Download the Word template issues this Word file.'),
('Word editor', 'Effective template read only', 'Open an effective template that has a Word layout.', 'Open the Word template shows it read only: nothing is editable and there is no Save.'),
('Word editor', 'Edit a draft before the AI designer reads it', 'In eBMR and eBPR, Design from draft (AI), choose a Word draft, press Edit in Word editor, change a limit and save, then Design with AI.', 'The design uses the edited draft (for example mixing time NLT 45 minutes).')
]
for i, (mod, t, s, e) in enumerate(C):
    for c, v in enumerate(['TC-%04d' % (n + 1 + i), mod, t, s, e, None, None, None, None]):
        cell = ws.cell(row=last + 1 + i, column=c + 1); cell.value = v; cell._style = copy.copy(st[c])
new_last = last + len(C)
for row in wb['Summary'].iter_rows():
    for c in row:
        if isinstance(c.value, str) and str(last) in c.value: c.value = c.value.replace(str(last), str(new_last))
wb.save(OUT); print('cases', new_last - 1, 'added', len(C))
