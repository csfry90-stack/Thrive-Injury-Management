import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { AuthCard } from "@/components/AuthCard";

export default async function Home() {
  const p = await getProfile();
  if (p?.role === "thrive_admin") redirect("/admin");
  if (p) redirect("/cases");
  return (
    <AuthCard title="Your account isn't set up yet" intro="You've signed in, but Thrive hasn't linked your account to an employer. Contact Cam at Thrive to finish setting it up.">
      <form action="/auth/signout" method="post">
        <button className="btn">Sign out</button>
      </form>
    </AuthCard>
  );
}
