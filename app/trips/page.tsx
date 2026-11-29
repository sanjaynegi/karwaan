import Link from "next/link";
import type { Metadata } from "next";
import { getMyTrips } from "@/lib/my-trips";
import { getCurrentUser } from "@/lib/session";
import { maskPhone } from "@/lib/phone";
import TripList, { AuthNav, Brandbar } from "../trip-list";

export const metadata: Metadata = { title: "My trips · Caravan" };

export default async function MyTripsPage() {
  const [trips, user] = await Promise.all([getMyTrips(), getCurrentUser()]);
  const created = trips.filter((t) => t.role === "coordinator").length;

  return (
    <main className="page">
      <Brandbar
        right={
          <>
            <Link href="/#create" className="navlink">+ New trip</Link>
            <AuthNav user={user} next="/trips" />
          </>
        }
      />

      <div className="card">
        <h1 className="title">My trips</h1>
        <p className="sub">
          {trips.length === 0
            ? "You haven't created or joined any trips on this device yet."
            : `${created} created by you · ${trips.length - created} joined.`}{" "}
          {user ? `Synced to ${maskPhone(user.phone)}.` : "Saved on this device only."}
        </p>
        {!user && (
          <div className="note-sm warn" style={{ marginBottom: 14 }}>
            {trips.length > 0
              ? "Clearing your browser or switching phones will lose these. "
              : "Joined trips on another phone, or cleared your browser? "}
            <Link href="/signin?next=/trips" className="navlink">Sign in with your phone</Link>
            {trips.length > 0 ? " to keep them safe." : " to get them back."}
          </div>
        )}

        {trips.length === 0 ? (
          <Link href="/" className="btn primary block">Start a trip</Link>
        ) : (
          <TripList trips={trips} />
        )}
      </div>

      <p className="footlink">
        {user
          ? "Sign in with the same number on any device to see these trips."
          : "Trips are remembered in this browser until you sign in with your phone."}
      </p>
    </main>
  );
}
