import Link from "next/link";
import { ArrowRight, ClipboardList } from "lucide-react";
import { redirect } from "next/navigation";
import { AccountLayout } from "@/components/account-layout";
import { CustomerOrderRequestForm } from "@/components/customer-order-request-form";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/datetime";

type Query = { message?: string; error?: string; order_id?: string };
const requestLabels: Record<string,string> = { cancel: "Cancellation", return: "Return", exchange: "Exchange" };

export default async function CustomerRequestsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return <div className="wrap"><div className="notice">Customer requests become available after Supabase is configured.</div></div>;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Faccount%2Frequests");
  const [{ data: orders, error: ordersError }, { data: requests, error: requestsError }] = await Promise.all([
    supabase.from("orders").select("id,order_number,status").eq("customer_id",user.id).eq("payment_environment","live").order("created_at",{ascending:false}).limit(100),
    supabase.from("customer_requests").select("id,order_id,order_number,request_type,reason,details,status,created_at,processed_at,return_number,return_items,admin_created,deleted_at,orders!customer_requests_order_id_fkey(return_status,refund_status)").eq("customer_id",user.id).is("deleted_at", null).order("created_at",{ascending:false}).limit(100),
  ]);
  const orderRequests = (requests ?? []).filter((request) => request.request_type !== "account_deletion");
  const selectedOrder = query.order_id ? (orders ?? []).find((order) => order.id === query.order_id) : null;
  const requestableOrders = selectedOrder ? [selectedOrder] : orders ?? [];
  return <AccountLayout active="requests"><div className="account-requests-page">
    <header className="account-subpage-heading"><div><span className="section-kicker">ORDER CARE</span><h1>Returns, exchanges & cancellations</h1><p>Send a request and the BlitzKart team will review it.</p></div><span className="account-heading-icon"><ClipboardList size={20}/></span></header>
    {query.message ? <p className="notice account-message" role="status">{query.message}</p> : null}
    {query.error ? <p className="error account-message" role="alert">{query.error}</p> : null}
    <section className="account-card customer-request-card"><div className="account-card-heading"><div><h2>Start an order request</h2><p>Cancellation is blocked once an order is out for delivery. Returns and exchanges can be requested after delivery.</p></div></div>
      {ordersError ? <p className="error">Orders could not be loaded. Refresh this page and try again.</p> : <CustomerOrderRequestForm orders={requestableOrders} initialOrderId={selectedOrder?.id}/>}
    </section>
    <section className="account-card customer-request-history"><div className="account-card-heading"><div><h2>Your requests</h2><p>Requests sent from your BlitzKart account</p></div></div>
      {requestsError ? <p className="error">Request history could not be loaded. Confirm migration 0017 is applied and try again.</p> : orderRequests.length ? <div className="customer-request-list">{orderRequests.map((request:any) => { const isReturn = ["return","exchange"].includes(request.request_type); const orderReturnStatus=request.orders?.return_status; const returnStatus=orderReturnStatus === "return_rejected" ? orderReturnStatus : request.orders?.refund_status === "refunded" ? "refunded" : request.orders?.refund_status === "refund_pending" && ["item_received","returned_successfully"].includes(orderReturnStatus ?? "") ? "refund_initiated" : orderReturnStatus; const displayStatus=isReturn ? returnStatus || request.status : request.status; return <article key={request.id}><div className="customer-request-list-heading"><strong>{request.return_number ? `${request.return_number} · ` : ""}{requestLabels[request.request_type] ?? "Customer request"}{request.order_number ? ` · ${request.order_number}` : ""}</strong><span className={`status status-${displayStatus}`}>{String(displayStatus).replaceAll("_"," ")}</span></div><p>{request.reason}</p>{request.details ? <small>{request.details}</small> : null}{request.return_items?.length ? <ul>{request.return_items.map((item:any,index:number)=><li key={`${item.order_item_id}-${index}`}>{item.quantity} × {item.name} · {item.sku}</li>)}</ul> : null}{request.order_id ? <Link href={`/account/orders/${request.order_id}`}>View order and return tracking</Link> : null}<time>{formatDateTime(request.created_at)}</time></article>; })}</div> : <p className="muted account-section-empty">You haven’t sent an order request yet.</p>}
    </section>
    <p className="account-support-back"><Link href="/account/orders">Back to my orders <ArrowRight size={15}/></Link></p>
  </div></AccountLayout>;
}
