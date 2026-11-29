import Link from "next/link";

export default function NotFound() {
  return (
    <main className="page">
      <div className="brandbar">
        <div className="mark" aria-hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 17h13V7H3z" /><path d="M16 10h3l2 3v4h-5z" />
            <circle cx="7" cy="17" r="1.6" fill="#fff" /><circle cx="17.5" cy="17" r="1.6" fill="#fff" />
          </svg>
        </div>
        <b>Caravan</b>
      </div>
      <div className="card">
        <h1 className="title">This trip isn&apos;t here</h1>
        <p className="sub">The link may be mistyped, or the trip was removed. Check the link your coordinator shared.</p>
        <Link className="btn primary" href="/">Start a new trip</Link>
      </div>
    </main>
  );
}
