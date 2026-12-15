import { Suspense } from "react";
import { Nav, NavLinks } from "@/components/nav";
import { Loading } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { logOut } from "@/server/actions";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col md:flex-row">
      <aside className="border-b border-stone-200 p-4 md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:border-r md:border-b-0">
        <div className="mb-4 px-3 text-lg font-semibold tracking-tight">Finance</div>
        <Suspense fallback={<NavLinks pathname="" />}>
          <Nav />
        </Suspense>
        <div className="mt-6 hidden border-t border-stone-200 pt-4 md:block">
          <Suspense fallback={null}>
            <UserBox />
          </Suspense>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </main>
    </div>
  );
}

async function UserBox() {
  const user = await requireUser();
  return (
    <div className="px-3 text-sm">
      <div className="truncate font-medium">{user.name}</div>
      <div className="truncate text-xs text-stone-500">{user.email}</div>
      <form action={logOut}>
        <button className="mt-2 text-xs text-stone-500 hover:text-stone-800">Log out</button>
      </form>
    </div>
  );
}
