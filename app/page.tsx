import Link from "next/link";
import { getMyTrips } from "@/lib/my-trips";
import { getCurrentUser } from "@/lib/session";
import CreateTripForm from "./create-trip-form";
import TripList, { AuthNav, Brandbar } from "./trip-list";

const PREVIEW = 3;

export default async function HomePage() {
  const [trips, user] = await Promise.all([getMyTrips(), getCurrentUser()]);
  const preview = trips.filter((t) => t.status !== "past").slice(0, PREVIEW);
  const shown = preview.length ? preview : trips.slice(0, PREVIEW);

  return (
    <main className="page">
      <Brandbar
        right={
          <>
            {trips.length > 0 && <Link href="/trips" className="navlink">My trips · {trips.length}</Link>}
            <AuthNav user={user} next="/" />
          </>
        }
      />

      {trips.length > 0 && (
        <div className="card">
          <div className="cardhead">
            <h2 className="sec">Your trips</h2>
            {trips.length > shown.length && (
              <Link href="/trips" className="navlink">See all {trips.length}</Link>
            )}
          </div>
          <TripList trips={shown} grouped={false} />
        </div>
      )}

      <CreateTripForm heading={trips.length ? "Start another trip" : "Start a trip"} />

      <p className="footlink">No account needed to join — only to create. Built for reunions, family trips & offsites.</p>
    </main>
  );
}
