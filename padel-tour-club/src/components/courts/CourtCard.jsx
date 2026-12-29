import Badge from '../shared/Badge'
import Button from '../shared/Button'
import courtPhotoImage from '../../assets/court-photo-ChoATy2v.jpeg'
import { Link } from 'react-router-dom'

function CourtCard({ court }) {
  const isBooked = court.status === 'booked'
  const isMaintenance = court.status === 'maintenance'
  const ctaLabel = isBooked ? 'Booked' : isMaintenance ? 'Maintenance' : 'Check Availability'
  const variant = isBooked || isMaintenance ? 'disabled' : 'primary'

  return (
    <article className="rounded-xl border border-[var(--ptc-border)] bg-white p-3">
      <img
        src={courtPhotoImage}
        alt={court.name}
        className="h-32 w-full rounded-lg object-cover"
      />
      <div className="mt-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{court.name}</h3>
        <Badge variant={court.status}>{court.status.charAt(0).toUpperCase() + court.status.slice(1)}</Badge>
      </div>
      <p className="mt-2 text-xs text-[var(--ptc-muted)]">Type: {court.type}</p>
      <p className="mt-1 text-xs text-[var(--ptc-muted)]">Surface: {court.surface}</p>
      {isBooked || isMaintenance ? (
        <Button variant={variant} disabled className="mt-4 w-full rounded-md py-1.5">
          {ctaLabel}
        </Button>
      ) : (
        <Link to="/booking" className="mt-4 block">
          <Button variant={variant} className="w-full rounded-md py-1.5">
            {ctaLabel}
          </Button>
        </Link>
      )}
    </article>
  )
}

export default CourtCard
