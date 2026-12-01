import type { EquipmentKind } from '~/domain/equipment'

export function GearIcon({ kind, className = 'h-5 w-5' }: { kind: EquipmentKind; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {kind === 'helmet' && (
        <>
          <path d="M4.5 13.5C4.5 7.5 8.2 4 13.2 4C17.4 4 20 6.8 20 11L19.2 15.5C18.8 17.8 16.8 19.5 14 19.5H7.5C5.6 19.5 4.5 18 4.5 15.8V13.5Z" />
          <path d="M12.2 7.5L19.6 8.6L19 13.4L12.6 12.8C11.4 12.6 11.2 8 12.2 7.5Z" />
          <path d="M10.5 16.2H15.5" />
        </>
      )}

      {kind === 'altimeter' && (
        <>
          <path d="M9.5 5.2V3H14.5V5.2" />
          <path d="M9.5 18.8V21H14.5V18.8" />
          <circle cx="12" cy="12" r="7" />
          <path d="M12 7.5V8.5" />
          <path d="M16.5 12H15.5" />
          <path d="M12 16.5V15.5" />
          <path d="M7.5 12H8.5" />
          <path d="M12 12L14.8 9.2" />
          <circle cx="12" cy="12" r="0.8" fill="currentColor" />
        </>
      )}

      {kind === 'audible' && (
        <>
          <rect x="7" y="4" width="10" height="16" rx="2.5" />
          <path d="M10 8.5H14" />
          <path d="M10 11.2H14" />
          <circle cx="12" cy="15.5" r="1.2" />
          <path d="M19.2 9.2C20.3 10.6 20.3 13.4 19.2 14.8" />
        </>
      )}

      {kind === 'jumpsuit' && (
        <>
          <path d="M9.5 3.5L12 5L14.5 3.5L19 6L20 11.5L17.5 12L16.5 8.5V20.5H13.5L12 14.5L10.5 20.5H7.5V8.5L6.5 12L4 11.5L5 6L9.5 3.5Z" />
          <path d="M12 5V13.5" />
        </>
      )}

      {kind === 'goggles' && (
        <>
          <path d="M4.5 10.5C4.5 8.5 6.4 7.5 8.8 7.5C10.5 7.5 11.3 8.8 12 8.8C12.7 8.8 13.5 7.5 15.2 7.5C17.6 7.5 19.5 8.5 19.5 10.5L19 14.2C18.8 15.8 17.2 16.5 15.2 16.5C13.5 16.5 12.8 14.5 12 14.5C11.2 14.5 10.5 16.5 8.8 16.5C6.8 16.5 5.2 15.8 5 14.2L4.5 10.5Z" />
          <path d="M4.5 11H2.5" />
          <path d="M19.5 11H21.5" />
          <path d="M7.2 10.4L8.6 9.6" />
        </>
      )}

      {kind === 'container' && (
        <>
          <path d="M8.5 4.5V2.8" />
          <path d="M15.5 4.5V2.8" />
          <rect x="6.5" y="4.5" width="11" height="15.5" rx="2.5" />
          <path d="M6.5 9.8Q12 11.6 17.5 9.8" />
          <path d="M12 10.8V14.5" />
          <path d="M17.5 17H19.5" />
        </>
      )}

      {kind === 'main_canopy' && (
        <>
          <path d="M3 10.2Q12 3.8 21 10.2L19.6 12.4Q12 8.6 4.4 12.4Z" />
          <path d="M8.5 7.5V10.6" />
          <path d="M12 6.8V10.2" />
          <path d="M15.5 7.5V10.6" />
          <path d="M5 12.4L10 19.5" />
          <path d="M10.2 11.2L11.2 19.5" />
          <path d="M13.8 11.2L12.8 19.5" />
          <path d="M19 12.4L14 19.5" />
        </>
      )}

      {kind === 'reserve_canopy' && (
        <>
          <path d="M4.5 9.8Q12 4.6 19.5 9.8L18.4 12Q12 8.8 5.6 12Z" />
          <path d="M9.5 7.4V10.2" />
          <path d="M14.5 7.4V10.2" />
          <path d="M6.5 12L10.5 16" />
          <path d="M17.5 12L13.5 16" />
          <path d="M9.5 19.5L12 15.2L14.5 19.5H9.5Z" />
        </>
      )}

      {kind === 'aad' && (
        <>
          <circle cx="12" cy="6.2" r="2.2" />
          <path d="M10.4 8.2V13.5" />
          <path d="M13.6 8.2V13.5" />
          <rect x="6" y="13.5" width="12" height="6.8" rx="1.5" />
          <path d="M9 16.9H11.8" />
          <circle cx="15" cy="16.9" r="0.7" fill="currentColor" />
        </>
      )}

      {kind === 'other' && (
        <>
          <path d="M4.5 11.5V6.5C4.5 5.4 5.4 4.5 6.5 4.5H11.5L19.2 12.2C20 13 20 14.3 19.2 15.1L15.1 19.2C14.3 20 13 20 12.2 19.2L4.5 11.5Z" />
          <circle cx="8.5" cy="8.5" r="1" fill="currentColor" />
        </>
      )}
    </svg>
  )
}
