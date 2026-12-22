import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from "jose";

type Login = { params: URLSearchParams; claims: JWTPayload };

export const fakeClient = { id: "test-client", secret: "test-secret" };

/**
 * A small copy of Google's login server for tests. It logs the visitor in at once, as `account`.
 * Set `forge` to change the next ID token the way an attacker or a broken server would.
 */
export async function startFakeGoogle() {
  const [real, stranger] = await Promise.all([generateKeyPair("RS256"), generateKeyPair("RS256")]);
  const publicKey = { ...(await exportJWK(real.publicKey)), kid: "key-1", alg: "RS256", use: "sig" };
  const codes = new Map<string, Login>();

  const google = {
    issuer: "",
    account: {
      sub: "google-1",
      email: "student@gmail.com",
      email_verified: true,
      name: "শিক্ষার্থী",
      picture: "https://lh3.googleusercontent.com/a/photo",
    } as JWTPayload,
    forge: undefined as undefined | { claims?: JWTPayload; signature?: "stranger" | "broken" },
    /** While true, every address answers with an error. */
    down: false,
    /** What a browser gets back from Google after the person chose an account. */
    approve(loginUrl: string): string {
      const params = new URL(loginUrl).searchParams;
      const code = randomUUID();
      codes.set(code, { params, claims: { ...google.account } });
      return answer(params, { code });
    },
    cancel(loginUrl: string): string {
      return answer(new URL(loginUrl).searchParams, { error: "access_denied" });
    },
    async close() {
      server.close();
      server.closeAllConnections();
      await once(server, "close");
    },
  };

  function answer(params: URLSearchParams, extra: Record<string, string>): string {
    const url = new URL(params.get("redirect_uri") ?? "");
    url.search = new URLSearchParams({
      ...extra,
      state: params.get("state") ?? "",
      iss: google.issuer,
    }).toString();
    return url.href;
  }

  async function idToken({ params, claims }: Login): Promise<string> {
    const { forge } = google;
    google.forge = undefined;
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({
      iss: google.issuer,
      aud: fakeClient.id,
      iat: now,
      exp: now + 3600,
      nonce: params.get("nonce"),
      ...claims,
      ...forge?.claims,
    })
      .setProtectedHeader({ alg: "RS256", kid: publicKey.kid })
      .sign(forge?.signature === "stranger" ? stranger.privateKey : real.privateKey);
    if (forge?.signature !== "broken") return token;

    // Change the content but keep the signature of the original.
    const [header, body = "", signature] = token.split(".");
    const content = JSON.parse(Buffer.from(body, "base64url").toString()) as JWTPayload;
    const changed = Buffer.from(JSON.stringify({ ...content, sub: "victim" })).toString("base64url");
    return `${header}.${changed}.${signature}`;
  }

  /** The checks Google makes before it gives a token. */
  async function exchange(request: IncomingMessage): Promise<object | undefined> {
    let body = "";
    for await (const chunk of request) body += chunk;
    const form = new URLSearchParams(body);
    const code = form.get("code") ?? "";
    const login = codes.get(code);
    codes.delete(code);
    const challenge = createHash("sha256")
      .update(form.get("code_verifier") ?? "")
      .digest("base64url");
    if (
      !login ||
      form.get("client_id") !== fakeClient.id ||
      form.get("client_secret") !== fakeClient.secret ||
      form.get("redirect_uri") !== login.params.get("redirect_uri") ||
      login.params.get("code_challenge_method") !== "S256" ||
      login.params.get("code_challenge") !== challenge
    ) {
      return undefined;
    }
    return { access_token: "unused", token_type: "Bearer", id_token: await idToken(login) };
  }

  const server = createServer((request, response) => {
    const send = (status: number, body: object) =>
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    const { pathname, searchParams } = new URL(request.url ?? "/", google.issuer);

    if (google.down) {
      send(503, {});
    } else if (pathname === "/.well-known/openid-configuration") {
      send(200, {
        issuer: google.issuer,
        authorization_endpoint: `${google.issuer}/authorize`,
        token_endpoint: `${google.issuer}/token`,
        jwks_uri: `${google.issuer}/keys`,
        response_types_supported: ["code"],
        subject_types_supported: ["public"],
        id_token_signing_alg_values_supported: ["RS256"],
        code_challenge_methods_supported: ["S256"],
        authorization_response_iss_parameter_supported: true,
      });
    } else if (pathname === "/keys") {
      send(200, { keys: [publicKey] });
    } else if (pathname === "/authorize") {
      response
        .writeHead(302, { location: google.approve(`${google.issuer}/authorize?${searchParams}`) })
        .end();
    } else if (pathname === "/token" && request.method === "POST") {
      void exchange(request).then((tokens) =>
        tokens ? send(200, tokens) : send(400, { error: "invalid_grant" }),
      );
    } else {
      send(404, {});
    }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  google.issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return google;
}

export type FakeGoogle = Awaited<ReturnType<typeof startFakeGoogle>>;
