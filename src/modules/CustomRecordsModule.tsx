import React, { useEffect, useState } from 'react';
import {
  Download,
  Edit3,
  Plus,
  Printer,
  Save,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { ModuleAccessToggleBar } from '../components/ModuleAccessToggleBar';
import { usePortal } from '../context/PortalContext';
import { generateDocId, handleFirestoreError, OperationType, schoolCol, schoolDoc } from '../lib/firebase';
import { exportRowsToCsv, limit, softDeleteToTrash } from '../lib/utils';
import { CustomTableRecord } from '../types/portal';

const PRESET_TEMPLATES = [
  {
    tableTitle: 'Scholarship List (छात्रवृत्ति विवरण)',
    description: 'Annual student scholarship distribution register.',
    columns: ['Student Name', 'Class', 'Category', 'Amount (NPR)', 'Received Date'],
    rows: [
      {
        'Student Name': 'Sita Tamang',
        Class: 'Class 6',
        Category: 'Dalit / Girls',
        'Amount (NPR)': '4000',
        'Received Date': '2083-01-20',
      },
    ],
  },
  {
    tableTitle: 'Mid-Day Meal (दिवा खाजा अभिलेख)',
    description: 'Daily tiffin menu, student count, and expenditure log.',
    columns: ['Date (BS)', 'Menu Item', 'Students Fed', 'Cost (NPR)', 'Remarks'],
    rows: [
      {
        'Date (BS)': '2083-01-15',
        'Menu Item': 'Jaulo / Egg',
        'Students Fed': '145',
        'Cost (NPR)': '2175',
        Remarks: 'Verified',
      },
    ],
  },
  {
    tableTitle: 'Library Books (पुस्तकालय किताब दर्ता)',
    description: 'Inventory of reference, literature, and textbook copies.',
    columns: ['Book Code', 'Title', 'Author / Publisher', 'Qty', 'Condition'],
    rows: [
      {
        'Book Code': 'LIB-001',
        Title: 'Nepali Sahitya Sangraha',
        'Author / Publisher': 'Sajha Prakashan',
        Qty: '12',
        Condition: 'Good',
      },
    ],
  },
  {
    tableTitle: 'Store Inventory (जिन्सी सामग्री अभिलेख)',
    description: 'Tracking of furniture, lab items, and sports equipment.',
    columns: ['Item Name', 'Unit', 'Quantity', 'Location', 'Status'],
    rows: [
      {
        'Item Name': 'Projector (Epson)',
        Unit: 'Pcs',
        Quantity: '2',
        Location: 'Smart Class',
        Status: 'Working',
      },
    ],
  },
];

export function CustomRecordsModule() {
  const { user, isStaff, canViewCustomRecords, schoolProfile, notify } = usePortal();

  const [tables, setTables] = useState<CustomTableRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingMeta, setEditingMeta] = useState(false);

  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formColumnsText, setFormColumnsText] = useState('Item, Quantity, Date, Remarks');
  const [newColName, setNewColName] = useState('');

  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CustomTableRecord | null>(null);

  useEffect(() => {
    if (!canViewCustomRecords) {
      setTables([]);
      setSelectedId('');
      return;
    }
    const q = query(
      schoolCol('customTables'),
      where('visibility', '==', 'school'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CustomTableRecord, 'id'>) }))
          .sort((a, b) => a.tableTitle.localeCompare(b.tableTitle));
        setTables(items);
        setSelectedId((prev) =>
          prev && items.some((x) => x.id === prev) ? prev : items[0]?.id || ''
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'customTables')
    );
    return () => unsub();
  }, [canViewCustomRecords]);

  const activeTable = tables.find((t) => t.id === selectedId) || null;

  const handleCreateFromPreset = async (preset: (typeof PRESET_TEMPLATES)[number]) => {
    if (!isStaff || !user) return;
    setSaving(true);
    try {
      const id = generateDocId('ctbl');
      await setDoc(schoolDoc('customTables', id), {
        tableTitle: preset.tableTitle,
        description: preset.description,
        columns: preset.columns,
        rows: preset.rows,
        createdBy: user.uid,
        visibility: 'school',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedId(id);
      notify(`Created "${preset.tableTitle}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'customTables');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTableMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStaff || !user || !formTitle.trim()) return;
    const cols = formColumnsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    if (cols.length === 0) {
      notify('Please specify at least one column heading.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editingMeta && activeTable) {
        await updateDoc(schoolDoc('customTables', activeTable.id), {
          tableTitle: formTitle.trim().slice(0, 180),
          description: formDesc.trim().slice(0, 600),
          columns: cols,
          updatedAt: serverTimestamp(),
        });
        notify('Table headings updated.');
      } else {
        const id = generateDocId('ctbl');
        await setDoc(schoolDoc('customTables', id), {
          tableTitle: formTitle.trim().slice(0, 180),
          description: formDesc.trim().slice(0, 600),
          columns: cols,
          rows: [],
          createdBy: user.uid,
          visibility: 'school',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setSelectedId(id);
        notify('Custom record table created.');
      }
      setCreateOpen(false);
      setEditingMeta(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'customTables');
    } finally {
      setSaving(false);
    }
  };

  const persistRows = async (nextRows: Array<Record<string, string>>) => {
    if (!activeTable || !isStaff) return;
    if (nextRows.length > 150) {
      notify('Maximum 150 rows per custom table.', 'error');
      return;
    }
    try {
      await updateDoc(schoolDoc('customTables', activeTable.id), {
        rows: nextRows,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customTables/${activeTable.id}`);
    }
  };

  const handleAddRow = () => {
    if (!activeTable) return;
    const emptyRow: Record<string, string> = {};
    activeTable.columns.forEach((c) => {
      emptyRow[c] = '';
    });
    void persistRows([...activeTable.rows, emptyRow]);
  };

  const handleAddColumn = async () => {
    if (!activeTable || !newColName.trim() || !isStaff) return;
    if (activeTable.columns.length >= 20) {
      notify('Maximum 20 columns allowed.', 'error');
      return;
    }
    const col = newColName.trim().slice(0, 80);
    if (activeTable.columns.includes(col)) {
      notify('Column already exists.', 'error');
      return;
    }
    try {
      await updateDoc(schoolDoc('customTables', activeTable.id), {
        columns: [...activeTable.columns, col],
        updatedAt: serverTimestamp(),
      });
      setNewColName('');
      notify(`Added column "${col}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customTables/${activeTable.id}`);
    }
  };

  const handleRemoveColumn = async (col: string) => {
    if (!activeTable || activeTable.columns.length <= 1 || !isStaff) return;
    try {
      await updateDoc(schoolDoc('customTables', activeTable.id), {
        columns: activeTable.columns.filter((c) => c !== col),
        updatedAt: serverTimestamp(),
      });
      notify(`Removed column "${col}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customTables/${activeTable.id}`);
    }
  };

  const handleCellBlur = (rowIdx: number, col: string, value: string) => {
    if (!activeTable) return;
    if ((activeTable.rows[rowIdx]?.[col] || '') === value) return;
    const nextRows = activeTable.rows.map((r, i) => (i === rowIdx ? { ...r, [col]: value } : r));
    void persistRows(nextRows);
  };

  const handleDeleteRow = (rowIdx: number) => {
    if (!activeTable) return;
    const nextRows = activeTable.rows.filter((_, i) => i !== rowIdx);
    void persistRows(nextRows);
    notify('Row removed.');
  };

  const handleExportCsv = () => {
    if (!activeTable) return;
    const safeName = activeTable.tableTitle.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 30);
    exportRowsToCsv(
      `${safeName}.csv`,
      activeTable.columns,
      activeTable.rows.map((r) => activeTable.columns.map((c) => r[c] || ''))
    );
    notify('CSV exported.');
  };

  const confirmDeleteTable = async () => {
    if (!deleteTarget) return;
    try {
      await softDeleteToTrash({
        originalCollection: 'customTables',
        originalDocId: deleteTarget.id,
        moduleName: 'Custom Record Builder',
        recordLabel: deleteTarget.tableTitle,
        snapshotData: deleteTarget as unknown as Record<string, unknown>,
      });
      notify('Custom table moved to Developer Trash Bin.');
      setDeleteTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 font-display">
            Dynamic Custom Record Builder
          </h1>
          <p className="text-sm text-slate-600 font-devanagari mt-0.5">
            छात्रवृत्ति, दिवा खाजा, पुस्तकालय, जिन्सी वा कुनै पनि अनुकूल अभिलेख तालिका बनाउनुहोस्
          </p>
        </div>
        {isStaff && (
          <button
            onClick={() => {
              setEditingMeta(false);
              setFormTitle('');
              setFormDesc('');
              setFormColumnsText('S.N., Name, Category, Amount, Date, Remarks');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0f2744] hover:bg-[#16365c] text-white rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Custom Table
          </button>
        )}
      </div>

      <ModuleAccessToggleBar moduleKey="custom_records" />

      {/* Quick Starters */}
      {isStaff && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 no-print">
          <p className="text-xs font-semibold text-slate-600">Quick-Start Templates:</p>
          <div className="flex flex-wrap gap-2">
            {PRESET_TEMPLATES.map((p) => (
              <button
                key={p.tableTitle}
                disabled={saving}
                onClick={() => void handleCreateFromPreset(p)}
                className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg border border-slate-200 cursor-pointer disabled:opacity-50"
              >
                + {p.tableTitle.split(' (')[0]}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Table List */}
        <aside className="lg:col-span-3 space-y-2 no-print">
          <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-1.5">
            <p className="text-xs font-bold text-slate-500 px-2 pb-1">
              Saved Tables ({tables.length})
            </p>
            {tables.length === 0 ? (
              <p className="text-xs text-slate-500 px-2 py-4 text-center">
                No tables yet. Create one above or click a template.
              </p>
            ) : (
              tables.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg text-xs transition-colors cursor-pointer ${
                    activeTable?.id === t.id
                      ? 'bg-[#0f2744] text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <p className="truncate font-devanagari">{t.tableTitle}</p>
                  <p
                    className={`text-[10px] mt-0.5 tabular-nums ${
                      activeTable?.id === t.id ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {t.columns.length} cols · {t.rows.length} rows
                  </p>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Active Table Editor */}
        <section className="lg:col-span-9">
          {!activeTable ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <Table2 className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">
                Select or create a custom record table
              </p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {/* Print Header */}
              <div className="hidden print:block text-center py-3 border-b border-slate-300">
                <p className="text-lg font-bold text-[#0f2744] font-devanagari">
                  {schoolProfile.schoolNameNp}
                </p>
                <p className="text-xs text-slate-600">{activeTable.tableTitle}</p>
              </div>

              <div className="p-5 border-b border-slate-200 flex flex-wrap items-start justify-between gap-3 no-print">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 font-devanagari">
                    {activeTable.tableTitle}
                  </h2>
                  {activeTable.description && (
                    <p className="text-xs text-slate-500 mt-0.5">{activeTable.description}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg hover:bg-emerald-100 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> CSV
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                  {isStaff && (
                    <>
                      <button
                        onClick={() => {
                          setEditingMeta(true);
                          setFormTitle(activeTable.tableTitle);
                          setFormDesc(activeTable.description);
                          setFormColumnsText(activeTable.columns.join(', '));
                          setCreateOpen(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-[#0f2744] hover:bg-slate-100 rounded-lg cursor-pointer"
                        title="Edit Table Title / Columns"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setDeleteTarget(activeTable)}
                        className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Move Table to Trash"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Add Row / Column Toolbar */}
              {isStaff && (
                <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
                  <button
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#0f2744] text-white rounded-lg hover:bg-[#16365c] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Row
                  </button>
                  <div className="flex items-center gap-2">
                    <input
                      value={newColName}
                      onChange={(e) => setNewColName(e.target.value)}
                      placeholder="New column heading..."
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                    <button
                      onClick={() => void handleAddColumn()}
                      className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      + Column
                    </button>
                  </div>
                </div>
              )}

              {/* Data Grid */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="py-2.5 px-3 text-left text-xs font-semibold text-slate-500 w-10">
                        #
                      </th>
                      {activeTable.columns.map((col) => (
                        <th
                          key={col}
                          className="py-2.5 px-3 text-left text-xs font-bold text-slate-700 whitespace-nowrap"
                        >
                          <div className="flex items-center gap-1.5">
                            <span>{col}</span>
                            {isStaff && activeTable.columns.length > 1 && (
                              <button
                                onClick={() => void handleRemoveColumn(col)}
                                className="text-slate-300 hover:text-rose-600 no-print cursor-pointer"
                                title={`Remove column ${col}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </th>
                      ))}
                      {isStaff && (
                        <th className="py-2.5 px-3 text-right text-xs font-semibold text-slate-500 w-12 no-print">
                          Del
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeTable.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/60">
                        <td className="py-2 px-3 text-xs text-slate-400 tabular-nums">
                          {rIdx + 1}
                        </td>
                        {activeTable.columns.map((col) => (
                          <td key={col} className="py-1.5 px-2 min-w-[130px]">
                            {isStaff ? (
                              <input
                                key={`${activeTable.id}_${rIdx}_${col}_${row[col] || ''}`}
                                defaultValue={row[col] || ''}
                                onBlur={(e) => handleCellBlur(rIdx, col, e.target.value)}
                                className="w-full px-2 py-1 text-xs border border-transparent hover:border-slate-200 focus:border-[#0f2744] rounded bg-transparent focus:bg-white outline-none"
                              />
                            ) : (
                              <span className="text-xs text-slate-800 px-2">{row[col] || '—'}</span>
                            )}
                          </td>
                        ))}
                        {isStaff && (
                          <td className="py-2 px-3 text-right no-print">
                            <button
                              onClick={() => handleDeleteRow(rIdx)}
                              className="p-1 text-slate-400 hover:text-rose-700 cursor-pointer"
                              title="Delete Row"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                    {activeTable.rows.length === 0 && (
                      <tr>
                        <td
                          colSpan={activeTable.columns.length + 2}
                          className="py-8 text-center text-xs text-slate-500"
                        >
                          No rows yet. Click &ldquo;Add Row&rdquo; above to start recording entries.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {isStaff && (
                <div className="px-5 py-2.5 bg-slate-50/60 border-t border-slate-100 text-[11px] text-slate-500 flex items-center gap-1.5 no-print">
                  <Save className="w-3 h-3" /> Cells auto-save when you click outside or press Tab.
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Create/Edit Meta Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveTableMeta(e)}
            className="w-full max-w-lg bg-white rounded-xl p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingMeta ? 'Edit Table Structure' : 'Create Custom Record Table'}
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Table Title *
              </label>
              <input
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Scholarship List / Mid-Day Meal Log"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-devanagari"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Description (Optional)
              </label>
              <input
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder="Short purpose of this register"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Column Headings (comma-separated, max 20) *
              </label>
              <textarea
                required
                rows={3}
                value={formColumnsText}
                onChange={(e) => setFormColumnsText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 text-sm bg-slate-100 rounded-lg text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-semibold bg-[#0f2744] text-white rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : editingMeta ? 'Update Table' : 'Create Table'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Move Table to Trash?</h3>
            <p className="text-sm text-slate-600">
              &ldquo;{deleteTarget.tableTitle}&rdquo; will be moved to the recoverable Developer Trash Bin.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void confirmDeleteTable()}
                className="px-4 py-2 text-sm font-semibold bg-rose-700 text-white rounded-lg cursor-pointer"
              >
                Move to Trash
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
