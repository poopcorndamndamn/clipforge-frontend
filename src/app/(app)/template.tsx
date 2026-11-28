// Re-mounts on every in-app navigation, giving each screen a short (260ms) ease-out entrance.
// CSS-only so it stays smooth while the next route's data is loading on the main thread.
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="cf-enter">{children}</div>;
}
