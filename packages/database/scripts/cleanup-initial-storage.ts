import process from "node:process";

type StorageObject = {
  bucket: string;
  path: string;
};

const preservedSkin: StorageObject = {
  bucket: "private-skins",
  path: "30eb9307-22e5-4043-9490-ef89fecadd4d/d8b41290-46d5-474e-ae74-9a56646cfb47.png",
};

// These exact files became unreferenced after the initial-state reset.
// The only preserved skin object is deliberately excluded.
const staleObjects: StorageObject[] = [
  {
    bucket: "private-skins",
    path: "e5070dbe-cbcd-42cc-9347-86296c1ec516/21b1fb59-f3d0-4245-8a70-2cf8ddaeb506.png",
  },
  {
    bucket: "private-skins",
    path: "e5070dbe-cbcd-42cc-9347-86296c1ec516/3da0eb23-e36a-4674-a95c-c2471540ae55.jpg",
  },
  {
    bucket: "profile-avatars",
    path: "e5070dbe-cbcd-42cc-9347-86296c1ec516/3933c41b-287e-4976-9470-663f9508084e.png",
  },
  {
    bucket: "profile-avatars",
    path: "e5070dbe-cbcd-42cc-9347-86296c1ec516/5273323d-dc34-4cc2-b19d-36c6f5760981.png",
  },
  {
    bucket: "clan-media",
    path: "28371d2f-b4dc-480e-a521-d6b03e36261b/f66ca601-c0fc-42f8-a962-cfadac4c7935.png",
  },
];

function isLegacyServiceRoleKey(value: string): boolean {
  const payload = value.split(".")[1];
  if (!payload) return false;

  try {
    const claims = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { role?: string };
    return claims.role === "service_role";
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const baseUrl = (
    process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  )?.replace(/\/$/, "");
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!baseUrl || !serviceKey) {
    throw new Error(
      "Set SUPABASE_URL and SUPABASE_SECRET_KEY in the root .env file.",
    );
  }

  if (
    !serviceKey.startsWith("sb_secret_") &&
    !isLegacyServiceRoleKey(serviceKey)
  ) {
    throw new Error(
      "A Supabase secret key or legacy service_role key is required. An anon/publishable key cannot delete Storage objects.",
    );
  }

  if (
    staleObjects.some(
      (item) =>
        item.bucket === preservedSkin.bucket &&
        item.path === preservedSkin.path,
    )
  ) {
    throw new Error(
      "Safety check failed: the preserved skin is in the delete list.",
    );
  }

  const apply = process.argv.includes("--apply");
  process.stdout.write(
    (apply ? "Deleting" : "Dry run — no files will be deleted") +
      " " +
      staleObjects.length +
      " obsolete Storage objects.\n",
  );
  process.stdout.write(
    "Preserving " + preservedSkin.bucket + "/" + preservedSkin.path + ".\n",
  );

  if (!apply) {
    for (const object of staleObjects) {
      process.stdout.write("  " + object.bucket + "/" + object.path + "\n");
    }
    process.stdout.write(
      "\nRe-run with --apply only after reviewing this exact file list.\n",
    );
    return;
  }

  const headers: Record<string, string> = {
    apikey: serviceKey,
    "Content-Type": "application/json",
  };
  if (!serviceKey.startsWith("sb_secret_")) {
    headers.Authorization = "Bearer " + serviceKey;
  }

  for (const object of staleObjects) {
    const response = await fetch(
      baseUrl + "/storage/v1/object/" + object.bucket,
      {
        method: "DELETE",
        headers,
        body: JSON.stringify({ prefixes: [object.path] }),
        cache: "no-store",
      },
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        "Storage delete failed for " +
          object.bucket +
          "/" +
          object.path +
          ": " +
          response.status +
          " " +
          detail.slice(0, 240),
      );
    }

    process.stdout.write(
      "  Removed " + object.bucket + "/" + object.path + "\n",
    );
  }

  process.stdout.write(
    "Storage cleanup completed. The preserved skin object was not touched.\n",
  );
}

main().catch((error: unknown) => {
  process.stderr.write(
    (error instanceof Error ? error.message : "Unknown Storage cleanup error") +
      "\n",
  );
  process.exitCode = 1;
});
