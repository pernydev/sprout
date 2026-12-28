import { PlusSignIcon } from '@hugeicons/core-free-icons'
import { Button } from '@/components/ui/button/button'
import { Icon } from '@/components/ui/lib/icons'
import { Tooltip } from '@/components/ui/tooltip/tooltip'
import styles from './create-button.module.css'

/** A page's main action, such as "New issue". Only its icon in a narrow panel. */
export function CreateButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <>
      <span className={styles.wide}>
        <Button size="sm" data-primary="" onClick={onClick}>
          <Icon icon={PlusSignIcon} size={16} />
          {label}
        </Button>
      </span>
      <span className={styles.compact}>
        <Tooltip content={label}>
          <Button size="sm" iconOnly data-primary="" aria-label={label} onClick={onClick}>
            <Icon icon={PlusSignIcon} size={16} />
          </Button>
        </Tooltip>
      </span>
    </>
  )
}
