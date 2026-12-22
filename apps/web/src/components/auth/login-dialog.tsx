"use client";

import {
  createContext,
  useContext,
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
import { mockLogin, mockReplaceDevice } from "@/lib/mock-data/auth-actions";
import { LogoImage } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import type { DeviceLimitPrompt, LoginResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DeviceLimitView, type DeviceLimitLabels } from "./device-limit-view";
import { requestAuthFocus, useAuthFocusTarget } from "./auth-focus";
import { GoogleIcon } from "./google-icon";
import { deferUntilProfileDone } from "./profile-gate";

/** Popup-এর সব লেখা server-এ চালু ভাষায় তৈরি (D-32); `terms`-এ শর্তাবলি ও গোপনীয়তা নীতির link */
export type LoginDialogLabels = {
  title: string;
  google: string;
  terms: ReactNode;
  close: string;
  /** A-05 তৃতীয় device-এ login (একই popup-এর ভেতরে) */
  deviceLimit: DeviceLimitLabels & { close: string };
};

/**
 * Popup কোন কাজের জন্য খোলা হলো (A-B03, D-118):
 * - না দিলে (header/ভাসমান "লগইন"): সাধারণ login — student হলে Dashboard-এ, user হলে একই page।
 * - দিলে (কার্টে যোগ, ফ্রি দেখো…): login-এর পর সবাই একই page-এ থাকে, popup বন্ধ হলে focus খোলার
 *   button-এ ফেরে, তারপর `afterLogin` চলে (যেমন ভিডিও চালু, cart-এ যোগ)। শুধু থাকতে চাইলে `{}`।
 */
export type LoginOptions = { afterLogin?: () => void };

const LoginDialogContext = createContext<((options?: LoginOptions) => void) | null>(null);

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
  labels,
  children,
}: {
  labels: LoginDialogLabels;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // Google-এর পরে student আগেই ২টা device-এ থাকলে: login-এর জায়গায় A-05 (A-B17)
  const [deviceLimit, setDeviceLimit] = useState<DeviceLimitPrompt | null>(null);
  // A-05-এর যে "লগআউট করো" চলছে (spinner)
  const [pendingDeviceId, setPendingDeviceId] = useState<string | null>(null);
  const router = useRouter();
  const [isLoggingIn, startLogin] = useTransition();

  // যে button থেকে খোলা হলো, বন্ধ হলে focus সেখানে ফেরে (video-dialog-এর মতো, D-103)
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const googleButtonRef = useRef<HTMLButtonElement | null>(null);
  // যে কাজের জন্য খোলা (না থাকলে null = সাধারণ login), আর login সফল হলে চালানোর কাজ
  const optionsRef = useRef<LoginOptions | null>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);
  // Login-এর পরে A-04 তথ্যের popup আসবে কি না — তাহলে কাজ সেই popup-এর পরে (D-124)
  const profilePendingRef = useRef(false);

  const openLogin = (options?: LoginOptions) => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    optionsRef.current = options ?? null;
    pendingActionRef.current = null;
    profilePendingRef.current = false;
    setDeviceLimit(null);
    setPendingDeviceId(null);
    setOpen(true);
  };

  // Google button (mock, D-114): cookie বসে → popup বন্ধ। সাধারণ login-এ student → Dashboard, user →
  // একই page নতুন অবস্থায় (spec D-B17); কোনো কাজের জন্য খোলা হলে একই page + সেই কাজ (D-118)।
  // Backend এলে এখানে Google-এর OAuth শুরু হবে।
  // Login-এর ফল নিয়ে পরের কাজ (Google button আর A-05-এর "লগআউট করো" দুটোরই)
  const finishLogin = (result: LoginResult) => {
    // Student আগেই ২টা device-এ: login হয়নি, popup খোলা থেকে A-05 দেখায় (A-B17)। Server বাকি ০ বলে
    // আটকালেও এখানে আসে — নতুন data-য় ধূসর রূপ।
    if (result.status === "device-limit") {
      setDeviceLimit(result.prompt);
      return;
    }
    const { status, profilePending } = result;
    const options = optionsRef.current;
    if (options) {
      // popup বন্ধের পর (onCloseAutoFocus) চলবে, যাতে focus আগে খোলার button-এ ফেরে
      pendingActionRef.current = options.afterLogin ?? null;
      profilePendingRef.current = profilePending;
      router.refresh();
    } else {
      returnFocusRef.current = null; // "লগইন" button আর থাকবে না…
      requestAuthFocus("account"); // …তাই focus নতুন profile ছবিতে (A1-5)
      if (status === "student") router.push(routes.dashboard);
      else router.refresh();
    }
    setOpen(false);
  };

  const continueWithGoogle = () => {
    startLogin(async () => finishLogin(await mockLogin()));
  };

  // A-05 "লগআউট করো" (A-B19): সেই device বাদ, এই device-এ login — আলাদা নিশ্চিতকরণ নেই। তারপর Google-এর
  // সফল login-এর মতোই (সাধারণ login-এ Dashboard; কোনো কাজের জন্য খোলা হলে একই page + সেই কাজ, D-118)।
  const logoutDevice = (deviceId: string) => {
    setPendingDeviceId(deviceId);
    startLogin(async () => {
      const result = await mockReplaceDevice(deviceId);
      setPendingDeviceId(null);
      finishLogin(result);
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

  return (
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
              googleButtonRef.current?.focus();
            }}
            onCloseAutoFocus={(event) => {
              const target = returnFocusRef.current;
              // Radix নিজে খোলার আগের element-এ focus ফেরায়; সাধারণ login-এর পর সেটা ("লগইন") আর থাকে না,
              // তখন Radix-কে থামানো হয় — focus নেয় নতুন profile ছবি (`requestAuthFocus`, A1-5)
              event.preventDefault();
              if (target?.isConnected) target.focus();
              // Login-এর পরের কাজ (শুধু সফল login-এ বসানো থাকে; Esc/× দিলে null)
              const action = pendingActionRef.current;
              const wasContextual = optionsRef.current !== null;
              pendingActionRef.current = null;
              optionsRef.current = null;
              // A-04 তথ্যের popup আসছে: কাজ আর ফেরার button সেই popup-এর জন্য রেখে দেওয়া (D-124)
              if (wasContextual && profilePendingRef.current) deferUntilProfileDone(action, target ?? null);
              else action?.();
              profilePendingRef.current = false;
            }}
            className={cn(
              // Mobile: দুই পাশে ১২px রেখে প্রায় পুরো চওড়া, padding ২২px; sm থেকে ৪৪০px, padding ৩২px।
              // নিচু screen-এ (বা keyboard খুললে) popup-এর ভেতরে scroll (A-B09)।
              "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-24px)] w-[calc(100%-24px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-y-auto rounded-2xl bg-card text-card-foreground shadow-[0_20px_50px_rgb(0_0_0/0.35)] outline-none dark:border",
              // A-05 (wireframe 03/04): ৫০০px, padding phone-এ ২০px, sm থেকে ৩০px
              deviceLimit ? "max-w-[500px] p-5 sm:p-[30px]" : "max-w-[440px] p-[22px] sm:p-8",
              "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 motion-reduce:animate-none!"
            )}
          >
            <Dialog.Close
              aria-label={deviceLimit ? labels.deviceLimit.close : labels.close}
              className="absolute top-3 right-3 flex size-11 items-center justify-center rounded-full bg-muted text-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <XIcon aria-hidden="true" className="size-[18px]" strokeWidth={2.2} />
            </Dialog.Close>

            {deviceLimit ? (
              <DeviceLimitView
                // বাকির সংখ্যা বদলালে (server আটকালে) নতুন করে বসে, focus আবার শিরোনামে
                key={deviceLimit.changesLeft}
                labels={labels.deviceLimit}
                prompt={deviceLimit}
                pendingDeviceId={pendingDeviceId}
                onLogoutDevice={logoutDevice}
              />
            ) : (
              <>
                <div className="flex flex-col items-center gap-2 text-center">
                  <LogoImage className="h-10" />
                  <Dialog.Title className="mt-1.5 text-2xl font-bold">{labels.title}</Dialog.Title>
                </div>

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
                  {labels.google}
                </Button>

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
  );
}

/** Login-এর পর কোথায় যাবে: undefined = সাধারণ login; string = সেই page (যেমন cart); null = একই page */
export type AfterLoginHref = string | null | undefined;

/** `afterLoginHref` থেকে `openLogin`-এর option (ভাসমান button আর `LoginButton`-এ একই নিয়ম) */
export function useOpenLoginFor() {
  const openLogin = useLoginDialog();
  const router = useRouter();
  return (afterLoginHref: AfterLoginHref) =>
    openLogin(
      afterLoginHref === undefined
        ? undefined
        : { afterLogin: afterLoginHref === null ? undefined : () => router.push(afterLoginHref) }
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
