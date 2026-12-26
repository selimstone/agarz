import { redirect } from "next/navigation";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requested =
    params.mode === "register"
      ? "register"
      : params.mode === "forgot"
        ? "forgot"
        : "login";
  const query = new URLSearchParams({ auth: requested });
  if (typeof params.verified === "string")
    query.set("verified", params.verified);
  redirect("/?" + query.toString());
}
