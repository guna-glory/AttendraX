import React, { useState, useEffect } from 'react'

/**
 * Shows a scrollable table preview of parsed file data.
 *
 * Props
 * ─────
 * columns       – string[] of column headers
 * rows          – object[] where keys match columns
 * maxRows       – max rows to display (default 10)
 * onConfirm     – called when user clicks "Confirm Import"
 * onCancel      – called when user clicks "Cancel"
 * loading       – shows loading state on confirm button
 * editable      – if true, renders input fields for editing (default false)
 */
export default function PreviewTable({
  columns = [],
  rows = [],
  maxRows = 10,
  onConfirm,
  onCancel,
  loading = false,
  editable = false,
}) {
  if (!columns.length || !rows.length) return null

  // Local editable state
  const [tableData, setTableData] = useState(rows)

  // Sync external changes
  useEffect(() => {
    setTableData(rows)
  }, [rows])

  // Handle cell change
  const handleCellChange = (rowIdx, colName, newValue) => {
    setTableData(prev => {
      const updated = [...prev]
      updated[rowIdx] = { ...updated[rowIdx], [colName]: newValue }
      return updated
    })
  }

  // Handle confirm with editable data
  const handleConfirm = () => {
    editable ? onConfirm(tableData) : onConfirm()
  }

  const displayRows = tableData.slice(0, maxRows)

  return (
    <div className="mt-4 rounded-xl border border-border bg-surface shadow-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-surface2/50">
        <div>
          <span className="text-sm font-semibold text-fg">Preview</span>
          <span className="ml-2 text-xs text-muted">
            Showing {displayRows.length} of {rows.length} rows
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-muted bg-surface2 hover:bg-border transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-primary hover:bg-primary/90 transition disabled:opacity-50 flex items-center gap-1.5"
          >
            {loading && (
              <span className="inline-block w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            Confirm Import
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto max-h-[320px] overflow-y-auto">
        <table className="w-full text-sm">
          <thead className="bg-surface2/80 sticky top-0">
            <tr>
              <th className="px-3 py-2 text-left text-xs font-semibold text-muted w-10">#</th>
              {columns.map((col) => (
                <th
                  key={col}
                  className="px-3 py-2 text-left text-xs font-semibold text-muted whitespace-nowrap"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {displayRows.map((row, idx) => (
              <tr key={idx} className="hover:bg-surface2/30 transition">
                <td className="px-3 py-2 text-xs text-muted">{idx + 1}</td>
                {columns.map((col) => (
                  <td
                    key={col}
                    className="px-3 py-2 text-xs text-fg whitespace-nowrap max-w-[200px]"
                  >
                    {editable ? (
                      <input
                        type="text"
                        value={row[col] ?? ''}
                        onChange={(e) => handleCellChange(idx, col, e.target.value)}
                        className="w-full px-2 py-1 bg-surface border border-border rounded text-fg text-xs focus:outline-none focus:ring-2 focus:ring-primary/50"
                      />
                    ) : (
                      <span className="truncate">{row[col] ?? ''}</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.length > maxRows && (
        <div className="px-4 py-2 border-t border-border bg-surface2/30 text-center">
          <span className="text-xs text-muted">
            …and {rows.length - maxRows} more rows
          </span>
        </div>
      )}
    </div>
  )
}
