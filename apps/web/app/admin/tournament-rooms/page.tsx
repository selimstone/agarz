import TournamentRoomManager from "../tournament-room-manager";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminTournamentRoomsPage() {
  await requireAdminPageAccess(["owner", "administrator"]);
  return <TournamentRoomManager />;
}
