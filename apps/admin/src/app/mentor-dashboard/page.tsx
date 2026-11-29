import { redirect } from "next/navigation";

/** The old mentor dashboard is now part of the mentor's Dashboard (/today). */
export default function MentorDashboardPage() {
  redirect("/today");
}
