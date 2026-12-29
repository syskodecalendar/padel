import Container from '../components/shared/Container'

function PlaceholderPage({ title }) {
  return (
    <section className="py-20">
      <Container className="rounded-3xl border border-[var(--ptc-border)] bg-white p-10 text-center">
        <h1 className="font-display text-4xl">{title}</h1>
        <p className="mt-3 text-[var(--ptc-muted)]">This page is intentionally a placeholder in the current scope.</p>
      </Container>
    </section>
  )
}

export default PlaceholderPage
