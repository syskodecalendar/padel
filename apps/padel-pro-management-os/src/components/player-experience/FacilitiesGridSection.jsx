import MediaCard from '../shared/MediaCard'
import SectionTitle from '../shared/SectionTitle'

function FacilitiesGridSection() {
  const cards = [
    {
      title: 'WPT Standard Courts',
      subtitle: '12 indoor panoramic courts',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuAa9iLZUCpGItfU_SCs9AO_YQUIHCCSbm-zUr6BmH8HYWrTuz_XHmKN1V2k08FI8nNwmE5EjVRViVscz3pDpjIjwUviADFxS14TNarMBYIdKZa2Tqr717jf-7Oe4V2jenlhYx33D3drJF1VMpZj37r2ymDAvZFWhpiRQaScISz50fTPhB4dtpLX_36UQdDNCJs7pCip4B17EWeR1tP5jHGMj-tSLbXgKD3A8oHRy6PrvFIzcKEHvRWZdIoDNc7MybQa3BOhjCwiwA',
    },
    {
      title: 'Elite Coaching',
      subtitle: 'Certified instructors',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuD7FbPTok0yVKSZRFevMQN5cAc8lGBFJzY3Uj6UiKJAV0d_mandlqv5cYBqryU04b942RpNnUbTORjgPMNnCkUEYGIlspXRyPtTu4DnhkFixZEMlT1_bcAoxIhQynY_MVpURN68DeN2R0MzbOzQcurDx2yawAP1SSE_J2fz1TpnVlLe5HF39SWhQ0TJy6kDkTXjNZkkMmpGueTJSvGhxtF9xMRefsB4jQWERkQFhkPhH3gg6jASBKrAoo5rdTGvWN4usb9TGbtR_A',
    },
    {
      title: 'Rental Gear',
      subtitle: 'Premium rackets',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuDL0Falqc_bPoTP-QOjW519nwAQ1decnOLc8ysubDVSs0Jjw-8np4fR8qTkPIqfDwCNdZbrHqlwxzwVRLGzyC3HyNQrIea2CWEDpTx_orwxWauSA2UiO6zFUeclc957HXVDudzQSM3bSTkUz-TfPC9UICZbKk6QA2DUek-ncuBjSOaxWRKTli97T67ITzUarPfDdg7Nc-jeZ8vcgpZsKuXZL3QXh5rqUrzSeN8R7o1WX2T6PU793IMw6VpxtOa1cdcEZQKwrvCq2g',
    },
    {
      title: 'Recovery Zone',
      subtitle: 'Sports rehab and recovery',
      image:
        'https://lh3.googleusercontent.com/aida-public/AB6AXuCrnA10qtt1pJzvsF_YWek4ayyUTB1NiQ-RWlVT1Y5JlDd1ZDmZesPAxota4gNn6vWUkZ8NB0GzMt-IIv-D1xGpEKOpygOm5676E37dnQtcfwS04fNAzqqGFdZhs3lksWEWktggUtknsCWNda0xecKx3Cm4KVsZIgvp6M0sMl_bY8HXZaXi2n4GEgRsWb03bGVQwPtzN-mAi4QKEalp5XjhzWLhbWazRIPADnwPh9OdA5OyNCWSPZIURAHHBTf6KlA2cmssBFf6Ug',
    },
  ]

  return (
    <section className="section-shell py-16 sm:py-24">
      <div className="mb-8 text-center">
        <SectionTitle title="Pro" accent="Facilities" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map((card) => (
          <MediaCard key={card.title} image={card.image} title={card.title} subtitle={card.subtitle} />
        ))}
      </div>
    </section>
  )
}

export default FacilitiesGridSection
