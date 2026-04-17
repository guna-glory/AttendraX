import React, { useState, useEffect } from 'react'
import Modal from './Modal.jsx'
import Button from './Button.jsx'
import Spinner from './Spinner.jsx'

export default function ConfirmDialog({ 
  open, 
  isOpen,
  title, 
  message, 
  confirmText = 'Confirm', 
  cancelText = 'Cancel',
  confirmVariant = 'primary',
  onConfirm, 
  onClose,
  onCancel,
  isDestructive = false,
  isLoading = false,
  expectedInput = null,
}) {
  const [inputValue, setInputValue] = useState('')

  // Support both open and isOpen props
  const isDialogOpen = open !== undefined ? open : isOpen
  
  // Support both onClose and onCancel props
  const handleClose = onCancel || onClose

  useEffect(() => {
    if (!isDialogOpen) {
      setInputValue('')
    }
  }, [isDialogOpen])
  
  // Determine button variant based on isDestructive
  const buttonVariant = isDestructive ? 'danger' : confirmVariant

  const isConfirmDisabled = isLoading || (expectedInput && inputValue !== expectedInput)
  
  return (
    <Modal open={isDialogOpen} title={title} onClose={handleClose}>
      <div className="text-sm text-gray-600 dark:text-gray-400 mb-4">{message}</div>
      
      {expectedInput && (
        <div className="mb-4">
          <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest mb-2">
            Type <span className="text-red-500">"{expectedInput}"</span> to confirm:
          </label>
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={expectedInput}
            className="w-full px-4 py-3 bg-gray-50/50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-500 rounded-2xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:focus:ring-red-500/30 transition-all text-center tracking-widest"
            autoComplete="off"
            spellCheck="false"
          />
        </div>
      )}

      <div className="mt-5 flex items-center justify-end gap-2">
        <Button variant="secondary" onClick={handleClose} disabled={isLoading}>
          {cancelText}
        </Button>
        <Button 
          variant={buttonVariant} 
          onClick={onConfirm}
          disabled={isConfirmDisabled}
          loading={isLoading}
          className="flex items-center gap-2"
        >
          {confirmText}
        </Button>
      </div>
    </Modal>
  )
}
