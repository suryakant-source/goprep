import { redirect } from "next/navigation";

/**
 * The home page.
 *
 * This was the T0 placeholder ("Speaking Coach is running."), and it stayed after
 * the real screens shipped. A signed-out visitor never saw it, because the
 * middleware sends them to /login - but a signed-in one did, which is a blank page
 * with one grey line on the one address people type.
 *
 * Everyone who reaches this page has a session (the middleware guarantees it), so
 * there is nothing to render here: send them to the scenes list, which is where a
 * signed-in person starts in Phase 1. When the Today screen lands in Phase 2 this
 * becomes /today.
 */
export default function Home() {
  redirect("/scenes");
}
