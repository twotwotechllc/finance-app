export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-2xl font-semibold tracking-tight">Finance</div>
          <p className="text-sm text-stone-500">Give every euro a job.</p>
        </div>
        <div className="card p-6">{children}</div>
      </div>
    </main>
  );
}
