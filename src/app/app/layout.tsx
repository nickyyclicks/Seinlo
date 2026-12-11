import { SideNav, TabBar } from "./AppNav";

export const metadata = { title: "Seinlo" };
export const dynamic = "force-dynamic";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="sn-app">
      <SideNav />
      <main className="sn-app__main">
        <div className="sn-app__inner">{children}</div>
      </main>
      <TabBar />
    </div>
  );
}
