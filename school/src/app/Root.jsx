import { useMemo, useState } from "react";
import { AppProvider, useApp } from "../context/AppContext";
import { ToastHost } from "../components/Toast";
import YouBackdrop from "../components/YouBackdrop";
import GlassBackdrop from "../components/GlassBackdrop";
import BottomNav from "../components/BottomNav";
import SetupScreen, { Splash } from "../screens/SetupScreen";
import Auth from "../screens/Auth";
import Schedule from "../screens/Schedule";
import Bells from "../screens/Bells";
import Homework from "../screens/Homework";
import Settings from "../screens/Settings";
import Chat from "../screens/Chat";
import Admin from "../screens/Admin";
import { addDays, todayISO } from "../lib/dates";

/* Живой фон темы: аврора+сферы у Liquid Glass, блобы у Material You */
function ThemeBackdrop() {
  const { settings } = useApp();
  if (settings.visual === "glass") return <GlassBackdrop />;
  if (settings.visual === "you") return <YouBackdrop />;
  return null;
}

function Shell() {
  const { backend, session, isAdmin, homework } = useApp();
  const [tab, setTab] = useState("schedule");
  const [adminOpen, setAdminOpen] = useState(false);

  // бейдж на «ДЗ»: задания на сегодня и завтра
  const badge = useMemo(() => {
    const t = todayISO();
    const tm = addDays(t, 1);
    return homework.filter((h) => h.lesson_date === t || h.lesson_date === tm).length;
  }, [homework]);

  if (backend === "checking") return <Splash />;
  if (backend !== "ok") return <SetupScreen />;
  if (!session) return <Auth />;

  const openAdmin = () => setAdminOpen(true);

  return (
    <>
      <main className="mx-auto min-h-dvh max-w-[460px]">
        <div key={tab} className="anim-fade">
          {tab === "schedule" ? <Schedule onOpenAdmin={openAdmin} /> : null}
          {tab === "bells" ? <Bells /> : null}
          {tab === "homework" ? <Homework /> : null}
          {tab === "settings" ? <Settings onOpenAdmin={openAdmin} /> : null}
          {tab === "chat" ? <Chat /> : null}
        </div>
      </main>
      <BottomNav tab={tab} onChange={(t) => { setTab(t); window.scrollTo({ top: 0 }); }} badges={{ homework: badge > 0 ? (badge > 9 ? "9+" : badge) : 0 }} />
      {adminOpen && isAdmin ? <Admin onClose={() => setAdminOpen(false)} /> : null}
    </>
  );
}

export default function Root() {
  return (
    <AppProvider>
      <div className="app-bg" />
      <ThemeBackdrop />
      <Shell />
      <ToastHost />
    </AppProvider>
  );
}
