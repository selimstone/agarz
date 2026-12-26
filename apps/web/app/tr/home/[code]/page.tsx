import PublicProfileClient from "../../../public-profile-client";
export default async function Page({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <PublicProfileClient code={code} />;
}
