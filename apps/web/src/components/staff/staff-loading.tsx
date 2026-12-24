/** Admin-এর page-এর তথ্য আসার আগের কাঠামো: শিরোনাম আর একটা box-এর ধূসর জায়গা */
export function StaffLoading() {
  return (
    <div aria-busy="true" className="flex animate-pulse flex-col gap-5 motion-reduce:animate-none">
      <div className="h-11 w-56 max-w-full rounded-[10px] bg-muted" />
      <div className="h-[420px] rounded-[10px] border bg-card" />
    </div>
  );
}
