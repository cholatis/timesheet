import { redirect } from "next/navigation"

// /account has no page of its own - it lands on the first tab.
export default function AccountIndexPage() {
  redirect("/account/profile")
}
