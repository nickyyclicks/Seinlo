"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="sn-card sn-empty" role="alert">
      <h1 className="sn-empty__title">Dit lukte even niet</h1>
      <p className="sn-empty__text">Seinlo kon je gegevens niet laden. Probeer het opnieuw, of kom over een paar minuten terug.</p>
      <button className="sn-btn sn-btn--primary" onClick={reset}>Probeer opnieuw</button>
    </section>
  );
}
