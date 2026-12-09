import { redirect } from "next/navigation";

export default function EnterRedirect() {
  redirect("/signin");
}
