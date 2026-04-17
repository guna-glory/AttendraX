import React, { useCallback, useState } from 'react'
import { useDropzone } from 'react-dropzone'

/**
 * Reusable drag-and-drop file selector.
 *
 * Props
 * ─────
 * onFileSelected(file)  – callback with the chosen File object
 * accept                – object like { 'text/csv': ['.csv'], ... }
 * label                 – text shown in the drop area
 * description           – secondary helper text
 * disabled              – greys out the zone
 */
export default function FileDropZone({
  onFileSelected,
  accept,
  label = 'Drag & drop a file here, or click to browse',
  description = '',
  disabled = false,
}) {
  const [fileName, setFileName] = useState(null)

  const onDrop = useCallback(
    (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        const file = acceptedFiles[0]
        setFileName(file.name)
        onFileSelected?.(file)
      }
    },
    [onFileSelected],
  )

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept,
    multiple: false,
    disabled,
  })

  return (
    <div
      {...getRootProps()}
      className={[
        'mt-3 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 cursor-pointer transition-all duration-200',
        isDragActive
          ? 'border-primary bg-primary/10 scale-[1.01]'
          : 'border-border hover:border-primary/50 hover:bg-surface2/50',
        disabled ? 'opacity-50 cursor-not-allowed' : '',
      ].join(' ')}
    >
      <input {...getInputProps()} />

      {/* Icon */}
      <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center text-primary text-lg">
        ↑
      </div>

      {/* Main label */}
      <p className="text-sm text-fg font-medium text-center">{label}</p>

      {/* Description */}
      {description && (
        <p className="text-xs text-muted text-center">{description}</p>
      )}

      {/* Selected file */}
      {fileName && (
        <div className="flex items-center gap-2 mt-1 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20">
          <span className="text-xs text-primary font-medium truncate max-w-[200px]">
            📄 {fileName}
          </span>
        </div>
      )}
    </div>
  )
}
