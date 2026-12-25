import { useAuth } from "../auth.jsx";
import { Avatar } from "../components/Account.jsx";
import GoogleButton from "../components/GoogleButton.jsx";
import Header from "../components/Header.jsx";
import { OpenNotebook } from "../components/Notebook.jsx";

/** Sign in with Google, so notebooks follow you to every device. */
export default function SignInPage() {
  const { user, error, signIn } = useAuth();

  return (
    <div className="flex min-h-full flex-col">
      <Header />
      <main className="mx-auto grid max-w-[900px] flex-1 items-center gap-x-20 gap-y-10 px-6 py-12 md:grid-cols-[1fr_auto]">
        <div>
          <h1 className="text-[34px] font-medium leading-tight tracking-tight sm:text-[44px]">
            Keep your notebooks <span className="marker">on every device</span>
          </h1>
          <p className="mt-4 max-w-[44ch] text-[17px] leading-relaxed text-sky-soft">
            Sign in, and your highlights and margin notes come with you to your phone, a lab computer or a new laptop.
          </p>
          <div className="mt-8 max-w-[340px]">
            {user ? (
              <div className="flex items-center gap-3 rounded-xl border border-edge bg-raise p-3">
                <Avatar user={user} size={40} />
                <div className="min-w-0">
                  <p className="truncate font-medium">Signed in as {user.name}</p>
                  <a href="#/" className="text-[14.5px] text-sky-soft underline underline-offset-4 hover:text-sky">
                    Go to your notebooks
                  </a>
                </div>
              </div>
            ) : (
              <>
                <GoogleButton onCredential={signIn} />
                {error && <p className="mt-3 text-[14.5px] text-red-700">{error}</p>}
              </>
            )}
          </div>
          <p className="mt-6 max-w-[48ch] text-[13.5px] leading-relaxed text-sky-soft">
            ClassLens gets your name, email address and profile picture from Google. Nothing else, and never your password.
          </p>
        </div>
        <div className="max-md:hidden">
          <OpenNotebook>
            <p>{user?.name ?? "Your name"}</p>
            <p>notes + highlights</p>
            <p className="text-soft">on every device ✓</p>
          </OpenNotebook>
        </div>
      </main>
    </div>
  );
}
