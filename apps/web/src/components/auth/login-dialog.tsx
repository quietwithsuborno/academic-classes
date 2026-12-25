"use client";

import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useTransition,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { LoaderCircleIcon, XIcon } from "lucide-react";
import { routes } from "@/config/site";
import { api } from "@/lib/api/client";
import { completeApiLogin, getPendingDevices } from "@/lib/api/login-actions";
import { mockLogin, mockReplaceDevice } from "@/lib/mock-data/auth-actions";
import { LogoImage } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import type { DeviceLimitPrompt, LoginResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { UsesApiContext, endApiSession, goToGoogle, takeLoginOutcome } from "./api-login";
import { DeviceLimitView, type DeviceLimitLabels } from "./device-limit-view";
import { requestAuthFocus, useAuthFocusTarget } from "./auth-focus";
import { GoogleIcon } from "./google-icon";
import { findInAppBrowser } from "./in-app-browser";
import { releaseLoginIntent, saveLoginIntent, takeLoginIntent, type LoginIntent } from "./login-intent";
import { LoginMessage, type LoginMessageKind, type LoginMessageLabels } from "./login-message";
import { deferUntilProfileDone } from "./profile-gate";

/** Popup-এর সব লেখা server-এ চালু ভাষায় তৈরি (D-32); `terms`-এ শর্তাবলি ও গোপনীয়তা নীতির link */
export type LoginDialogLabels = {
  title: string;
  google: string;
  terms: ReactNode;
  close: string;
  /** A-05 তৃতীয় device-এ login (একই popup-এর ভেতরে) */
  deviceLimit: DeviceLimitLabels & { close: string };
  messages: LoginMessageLabels;
};

/** Popup-এর ভেতরে এখন কী */
type LoginView =
  | { kind: "login" }
  | { kind: "deviceLimit"; prompt: DeviceLimitPrompt }
  | { kind: "message"; message: LoginMessageKind };

/**
 * Popup কোন কাজের জন্য খোলা হলো (A-B03, D-118):
 * - না দিলে (header/ভাসমান "লগইন"): সাধারণ login — student হলে Dashboard-এ, user হলে একই page।
 * - দিলে (কার্টে যোগ, ফ্রি দেখো…): login-এর পর সবাই একই page-এ থাকে, তারপর সেই কাজ চলে (`login-intent.ts`)।
 */
const LoginDialogContext = createContext<((intent?: LoginIntent) => void) | null>(null);

/** যেকোনো জায়গা থেকে login popup খোলা (header, ভাসমান button, P-03-এর button — A-1) */
export function useLoginDialog() {
  const open = useContext(LoginDialogContext);
  if (!open) throw new Error("useLoginDialog: LoginDialogProvider-এর ভেতরে ব্যবহার করতে হবে");
  return open;
}

// A-03 Login popup (spec 5, Client 14 Nov): শুধু লোগো, "স্বাগতম!", Google button, শর্তাবলির লাইন।
// Root layout-এ একবার, তাই সব page-এ একই popup। Radix Dialog: Esc/×/বাইরে চাপলে বন্ধ (A-B01;
// লেখার ঘর নেই বলে বাইরে চাপলে সবসময় বন্ধ), focus ভেতরে আটকে থাকে, পেছনের page scroll হয় না।
export function LoginDialogProvider({
  usesApi,
  whatsappHref,
  isLoggedIn,
  endMessage,
  labels,
  children,
}: {
  /** false = mock login */
  usesApi: boolean;
  /** সাহায্যের link; নম্বর না থাকলে null */
  whatsappHref: string | null;
  /** API-তে login করা (mock-এ সবসময় false) */
  isLoggedIn: boolean;
  /** এই browser-এর login নিজে থেকে শেষ হয়ে থাকলে তার বার্তা (F-6) */
  endMessage: LoginMessageKind | null;
  labels: LoginDialogLabels;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<LoginView>({ kind: "login" });
  // Google-এর page আসা পর্যন্ত spinner
  const [isLeaving, setIsLeaving] = useState(false);
  // A-05-এর যে "লগআউট করো" চলছে (spinner)
  const [pendingDeviceId, setPendingDeviceId] = useState<string | null>(null);
  const router = useRouter();
  const [isWorking, startLogin] = useTransition();
  const isLoggingIn = isWorking || isLeaving;

  // যে button থেকে খোলা হলো, বন্ধ হলে focus সেখানে ফেরে (video-dialog-এর মতো, D-103)
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const googleButtonRef = useRef<HTMLButtonElement | null>(null);
  // যে কাজের জন্য খোলা (না থাকলে null = সাধারণ login), আর login সফল হলে চালানোর কাজ
  const intentRef = useRef<LoginIntent | null>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);

  const show = (next: LoginView) => {
    setView(next);
    setPendingDeviceId(null);
    setOpen(true);
  };

  const openLogin = (intent?: LoginIntent) => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    intentRef.current = intent ?? null;
    pendingActionRef.current = null;
    // Facebook/Messenger-এর ভেতরে Google login চলে না (F-4)
    const inAppBrowser = usesApi ? findInAppBrowser() : null;
    show(inAppBrowser ? { kind: "message", message: inAppBrowser } : { kind: "login" });
  };

  // Login-এর আগে চাওয়া কাজ; A-04 তথ্যের popup এলে সেটার পরে (D-124)
  const runIntent = (intent: LoginIntent, profilePending: boolean, focus: HTMLElement | null) => {
    const run = () => {
      if (intent.type === "goTo") router.push(intent.path);
      else if (intent.type !== "stay") releaseLoginIntent(intent);
    };
    if (profilePending) deferUntilProfileDone(run, focus);
    else run();
  };

  // Login-এর ফল নিয়ে পরের কাজ (Google আর A-05-এর "লগআউট করো" দুটোরই)। সাধারণ login-এ staff → প্রশ্নব্যাংক,
  // student → Dashboard, user → একই page (spec D-B17); কোনো কাজের জন্য হলে একই page + সেই কাজ (D-118)।
  const finishLogin = (result: LoginResult) => {
    // Student আগেই ২টা device-এ: login হয়নি, popup খোলা থেকে A-05 দেখায় (A-B17)। Server বাকি ০ বলে
    // আটকালেও এখানে আসে — নতুন data-য় ধূসর রূপ।
    if (result.status === "device-limit") {
      show({ kind: "deviceLimit", prompt: result.prompt });
      return;
    }
    const { status, profilePending, isStaff } = result;
    const intent = intentRef.current;
    intentRef.current = null;
    if (intent) {
      const focus = returnFocusRef.current;
      const run = () => runIntent(intent, profilePending, focus);
      router.refresh();
      // Popup খোলা থাকলে বন্ধের পর (onCloseAutoFocus), যাতে focus আগে খোলার button-এ ফেরে
      if (open) pendingActionRef.current = run;
      else run();
    } else {
      returnFocusRef.current = null; // "লগইন" button আর থাকবে না…
      requestAuthFocus("account"); // …তাই focus নতুন profile ছবিতে (A1-5)
      if (isStaff) router.push(routes.questionBank);
      else if (status === "student") router.push(routes.dashboard);
      else router.refresh();
    }
    setOpen(false);
  };

  const continueWithGoogle = () => {
    if (usesApi) {
      saveLoginIntent(intentRef.current);
      setIsLeaving(true);
      goToGoogle();
      return;
    }
    startLogin(async () => finishLogin(await mockLogin()));
  };

  const showFailed = () => show({ kind: "message", message: "failed" });

  // Google থেকে ফেরা (`?login=<ফল>`), বা login নিজে থেকে শেষ হয়ে যাওয়া। ঠিকানার ফল যে কেউ লিখতে পারে, তাই
  // login আসলেই হয়েছে কি না সেটা API-ই বলে।
  const arrive = useEffectEvent(async () => {
    const outcome = takeLoginOutcome();
    if (outcome === null) {
      if (!endMessage) return;
      show({ kind: "message", message: endMessage });
      await endApiSession(); // পুরোনো cookie মোছা, যাতে বার্তা একবারই আসে
      return;
    }
    intentRef.current = takeLoginIntent();
    if (isLoggedIn && outcome !== "ok") return; // বানানো link: login করা থাকলে login ব্যর্থ হতে পারে না
    try {
      if (outcome === "ok") {
        const result = await completeApiLogin();
        if (result) finishLogin(result);
      } else if (outcome === "device-limit") {
        const prompt = await getPendingDevices();
        if (prompt) show({ kind: "deviceLimit", prompt });
        else showFailed();
      } else if (outcome === "suspended") {
        show({ kind: "message", message: "suspended" });
      } else if (outcome === "failed") {
        showFailed();
      }
    } catch {
      showFailed(); // মাঝপথে network গেছে
    }
  });
  useEffect(() => {
    if (!usesApi) return;
    // একটু পরে, যাতে ততক্ষণে Next.js-এর router ঠিকানা বদলের খবর রাখা শুরু করে
    const timer = setTimeout(() => void arrive());
    return () => clearTimeout(timer);
  }, [usesApi, endMessage]);

  // Google-এর page থেকে browser-এর "back"-এ ফিরলে page আগের অবস্থাতেই ফেরে, spinner সহ
  useEffect(() => {
    const stopWaiting = () => setIsLeaving(false);
    window.addEventListener("pageshow", stopWaiting);
    return () => window.removeEventListener("pageshow", stopWaiting);
  }, []);

  // API-তে device বদল; list ততক্ষণে বদলে গেলে বা বাকি শেষ হলে নতুন list, সময় পেরোলে null
  const replaceDevice = async (deviceId: string): Promise<LoginResult | null> => {
    const { response } = await api.POST("/api/v1/auth/pending-device/replace", { body: { deviceId } });
    if (response.ok) return completeApiLogin();
    if (response.status !== 409 && response.status !== 400) return null;
    const prompt = await getPendingDevices();
    return prompt && { status: "device-limit", prompt };
  };

  // A-05 "লগআউট করো" (A-B19): সেই device বাদ, এই device-এ login — আলাদা নিশ্চিতকরণ নেই। তারপর Google-এর
  // সফল login-এর মতোই (সাধারণ login-এ Dashboard; কোনো কাজের জন্য খোলা হলে একই page + সেই কাজ, D-118)।
  const logoutDevice = (deviceId: string) => {
    setPendingDeviceId(deviceId);
    startLogin(async () => {
      const result = await (usesApi ? replaceDevice(deviceId).catch(() => null) : mockReplaceDevice(deviceId));
      setPendingDeviceId(null);
      if (result) finishLogin(result);
      else showFailed();
    });
  };

  // শর্তাবলি/গোপনীয়তা নীতির link-এ চাপলে নতুন page-এ যাওয়ার আগে popup বন্ধ
  // (popup layout-এ থাকে, তাই নিজে থেকে বন্ধ হতো না)
  const closeOnLink = (event: MouseEvent<HTMLElement>) => {
    if (event.target instanceof Element && event.target.closest("a")) {
      returnFocusRef.current = null;
      setOpen(false);
    }
  };

  const googleButton = (text: string) => (
    <Button
      ref={googleButtonRef}
      type="button"
      variant="outline"
      onClick={continueWithGoogle}
      disabled={isLoggingIn}
      aria-busy={isLoggingIn}
      className="h-14 gap-3 rounded-[10px] border-[1.5px] border-foreground/80 bg-card text-[17px] font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary dark:border-foreground/60 dark:bg-card"
    >
      {isLoggingIn ? (
        <LoaderCircleIcon aria-hidden="true" className="size-[22px] shrink-0 animate-spin motion-reduce:animate-none!" />
      ) : (
        <GoogleIcon className="size-[22px] shrink-0" />
      )}
      {text}
    </Button>
  );

  return (
    <UsesApiContext value={usesApi}>
      <LoginDialogContext.Provider value={openLogin}>
        {children}
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Portal>
            {/* পেছনের page হালকা গাঢ় আর ঝাপসা (wireframe: rgba(40,40,40,.45) + blur 4px; D-57-এর মতো blur) */}
            <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgb(40_40_40/0.45)] backdrop-blur-[4px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none!" />
            <Dialog.Content
              onOpenAutoFocus={(event) => {
                // প্রথম focus × না, মূল কাজের button-এ
                event.preventDefault();
                if (view.kind === "login") googleButtonRef.current?.focus();
              }}
              onCloseAutoFocus={(event) => {
                const target = returnFocusRef.current;
                // Radix নিজে খোলার আগের element-এ focus ফেরায়; সাধারণ login-এর পর সেটা ("লগইন") আর থাকে না,
                // তখন Radix-কে থামানো হয় — focus নেয় নতুন profile ছবি (`requestAuthFocus`, A1-5)
                event.preventDefault();
                if (target?.isConnected) target.focus();
                // Login-এর পরের কাজ (শুধু সফল login-এ বসানো থাকে; Esc/× দিলে null)
                const action = pendingActionRef.current;
                pendingActionRef.current = null;
                action?.();
              }}
              className={cn(
                // Mobile: দুই পাশে ১২px রেখে প্রায় পুরো চওড়া, padding ২২px; sm থেকে ৪৪০px, padding ৩২px।
                // নিচু screen-এ (বা keyboard খুললে) popup-এর ভেতরে scroll (A-B09)।
                "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[calc(100%-24px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-[0_20px_50px_rgb(0_0_0/0.35)] outline-none dark:border",
                // A-05 (wireframe 03/04): ৫০০px, padding phone-এ ২০px, sm থেকে ৩০px
                view.kind === "deviceLimit" ? "max-w-[500px] p-5 sm:p-[30px]" : "max-w-[440px] p-[22px] sm:p-8",
                "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none!"
              )}
            >
              <Dialog.Close
                aria-label={view.kind === "deviceLimit" ? labels.deviceLimit.close : labels.close}
                className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-full bg-muted text-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <XIcon aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
              </Dialog.Close>

              {view.kind === "deviceLimit" ? (
                <DeviceLimitView
                  // বাকির সংখ্যা বদলালে (server আটকালে) নতুন করে বসে, focus আবার শিরোনামে
                  key={view.prompt.changesLeft}
                  labels={labels.deviceLimit}
                  whatsappHref={whatsappHref}
                  prompt={view.prompt}
                  pendingDeviceId={pendingDeviceId}
                  onLogoutDevice={logoutDevice}
                />
              ) : view.kind === "message" ? (
                <LoginMessage kind={view.message} labels={labels.messages} whatsappHref={whatsappHref} renderGoogleButton={googleButton} />
              ) : (
                <>
                  <div className="flex flex-col items-center gap-2 text-center">
                    <LogoImage className="h-10" />
                    <Dialog.Title className="mt-1.5 text-2xl font-bold">{labels.title}</Dialog.Title>
                  </div>

                  {googleButton(labels.google)}

                  <Dialog.Description
                    onClick={closeOnLink}
                    className="text-center text-[13px] leading-[1.6] text-muted-foreground [&_a]:rounded-sm [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-primary [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-primary"
                  >
                    {labels.terms}
                  </Dialog.Description>
                </>
              )}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </LoginDialogContext.Provider>
    </UsesApiContext>
  );
}

/** Login-এর পর কোথায় যাবে: undefined = সাধারণ login; string = সেই page (যেমন cart); null = একই page */
export type AfterLoginHref = string | null | undefined;

/** `afterLoginHref` থেকে `openLogin`-এর কাজ (ভাসমান button আর `LoginButton`-এ একই নিয়ম) */
export function useOpenLoginFor() {
  const openLogin = useLoginDialog();
  return (afterLoginHref: AfterLoginHref) =>
    openLogin(
      afterLoginHref === undefined
        ? undefined
        : afterLoginHref === null
          ? { type: "stay" }
          : { type: "goTo", path: afterLoginHref }
    );
}

/** Popup খোলার button (header-এর "লগইন" আর visitor-এর cart icon); `children` = লেখা বা icon */
export function LoginButton({
  children,
  afterLoginHref,
  focusAfterLogout = false,
  ...props
}: Omit<ComponentProps<typeof Button>, "type" | "onClick" | "asChild" | "ref"> & {
  afterLoginHref?: AfterLoginHref;
  /** Logout-এর পর এই button focus নেয় (header-এর "লগইন"; phone-এ cart icon) */
  focusAfterLogout?: boolean;
}) {
  const openLoginFor = useOpenLoginFor();
  const ref = useAuthFocusTarget<HTMLButtonElement>(focusAfterLogout ? "login" : null);
  return (
    <Button ref={ref} type="button" aria-haspopup="dialog" onClick={() => openLoginFor(afterLoginHref)} {...props}>
      {children}
    </Button>
  );
}
