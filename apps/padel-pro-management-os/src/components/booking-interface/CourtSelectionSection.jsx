import MediaCard from '../shared/MediaCard'
import SectionTitle from '../shared/SectionTitle'

function CourtSelectionSection() {
  const courts = [
    {
      title: 'Center Court',
      subtitle: 'Indoor / Panorama',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuD_1QxFI0MBrPiVpLMjtBah0RVAANqcUClUIAFT12h6Q8NcVE7JzHGMbSRLkoTyIG1jJOBQSU9xbJabQs1aAueX4VXoumsV0LZD5t12n4_uzYRwdGP9FZOFTdMHhJJ1fU0Xaj3lPuHgrKMKH_n5NCHCgN1SXQ5YbIvQRcq3V2chLqPCdJlYdwElwGHaDPqPIW75lS22W4AApoKeI75OQhRAuMpHhedJ-a7VujjMheAR5tSt7SX2FPtmAJCVH-CJJ79C2ZErIKzybA',
    },
    {
      title: 'Sky Arena 02',
      subtitle: 'Outdoor / Scenic',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuBlr6A4095IBnSfjSie31LPBSo1w4uPxJ_C8jSC4dItUGby9qn9l4thrZEOvX7Jb5TSzlJjIh5PlyAZ--zpaU77aJ2osSIUtyFI0KjJh9TlJ595PGYGkK76_ljZipTCGrZd5r5rgqM5itCOdtCSUp5OO-A5jKZP9_njHk_ebNOrnz5IBelFXd0Cdsu1OaP4IP2nf8_LJ30ljCSqzup7fP7ya2fX-CbquNiyKc72ya66nvhAac60xptSLeAPwBWduoZENrTIfXb-jA',
    },
    {
      title: 'The Vault 03',
      subtitle: 'Indoor / Private',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuCNbjXLlNHiX29msd_k7WNyJSG6mNXigAUtUGz7FSaMIHblv-31sl-E4lEZ4ImzdYp02q1zg1sj3r0MKdGdUB7Bzc4Qr9B-mVpIAXVVJsQ3abuhw-Ja-TEqu0BW4PvUXQYTbqBS66pDN54TQydWy4ObyzH2wF5hKrUEAu3lqhhPVZcjWFhqXadNlrgZUdlAVzNHXPwMiKnCExvHiDZsIA9ffUzugUKBsUq38s3ULjnv7J3otFH-_3B0Ey657qk8eF0Fk9Gzma6zRw',
    },
  ]

  return (
    <section>
      <SectionTitle step="Step 03" title="Select" accent="Court" />
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {courts.map((court) => (
          <MediaCard key={court.title} image={court.image} title={court.title} subtitle={court.subtitle} />
        ))}
      </div>
    </section>
  )
}

export default CourtSelectionSection
