import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'

interface EditReactionDialogProps {
  name: string
  open: boolean
  onNameChange: (name: string) => void
  onOpenChange: (open: boolean) => void
  onSave: () => void
}

export function EditReactionDialog({ name, open, onNameChange, onOpenChange, onSave }: EditReactionDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="confirm-dialog">
          <div className="dialog-head">
            <Dialog.Title>编辑反应</Dialog.Title>
            <Dialog.Description className="sr-only">编辑反应名称。</Dialog.Description>
            <Dialog.Close asChild>
              <button className="icon-button" aria-label="关闭编辑反应">
                <X size={18} />
              </button>
            </Dialog.Close>
          </div>
          <div className="settings-form">
            <label>
              名称
              <input value={name} onChange={(event) => onNameChange(event.target.value)} />
            </label>
          </div>
          <div className="wizard-footer">
            <Dialog.Close asChild>
              <button>取消</button>
            </Dialog.Close>
            <button className="primary-action" onClick={onSave}>
              保存
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
