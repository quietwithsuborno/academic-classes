/** একই চাপ আবার পাঠালে একই চাবি, তাই দুবার লেখা হয় না। তথ্যে কিছু বদলালে নতুন চাবি। */
export class PressKeys {
  private readonly keys = new Map<string, string>();

  for(request: object): string {
    const content = JSON.stringify(request);
    const key = this.keys.get(content) ?? crypto.randomUUID();
    this.keys.set(content, key);
    return key;
  }
}
