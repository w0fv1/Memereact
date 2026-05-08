import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'

interface ConfirmDeleteDialogProps {
  open: boolean
  title: string
  targetName: string
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}

export function ConfirmDeleteDialog({ open, title, targetName, onOpenChange, onConfirm }: ConfirmDeleteDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="confirm-dialog">
          <div className="dialog-head">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Description className="sr-only">确认删除选中的项目。</Dialog.Description>
            <Dialog.Close asChild>
              <button className="icon-button" aria-label="关闭删除确认">
                <X size={18} />
              </button>
            </Dialog.Close>
          </div>
          <div className="confirm-body">
            <strong>{targetName}</strong>
          </div>
          <div className="wizard-footer">
            <Dialog.Close asChild>
              <button>取消</button>
            </Dialog.Close>
            <button className="danger solid-danger" onClick={onConfirm}>
              删除
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
