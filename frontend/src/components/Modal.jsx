import React from 'react'
import { createPortal } from 'react-dom'

export default function Modal({ open, title, children, onClose, maxWidthClass = 'max-w-xl' }) {
  if (!open) return null
  
  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose()
    }
  }
  
  return createPortal(
    <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 dark:bg-black/80 backdrop-blur-md"
      onClick={handleBackdropClick}
    >
      {/* Modal Content - centered */}
      <div 
        className={['w-full rounded-2xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 shadow-2xl overflow-hidden mx-4', maxWidthClass].join(' ')}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 px-6 py-4 bg-gray-50 dark:bg-gray-800">
          <div className="text-lg font-bold text-gray-900 dark:text-white">{title}</div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition"
          >
            Close
          </button>
        </div>
        
        {/* Content */}
        <div className="p-6 text-gray-900 dark:text-gray-50 bg-white dark:bg-gray-900">{children}</div>
      </div>
    </div>,
    document.body
  )
}
