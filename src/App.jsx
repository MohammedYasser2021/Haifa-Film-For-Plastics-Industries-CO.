import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash2, X, Upload, FileSpreadsheet, FileText } from "lucide-react";
import { useAuth } from "./lib/auth";
import { useI18n } from "./lib/i18n";
import { fetchDeliveries, fetchCustomers, saveDelivery, deleteDelivery, deleteDeliveries } from "./lib/api";
import { emptyDelivery, sortList, duplicateDelivery, deliveryCode } from "./lib/utils";
import { exportPdf, exportPdfMany } from "./lib/exportPdf";
import { exportCombined, fileName, deliveryName, startName } from "./lib/exportCombined";
import { useFeedback } from "./components/Feedback";
import { PageLoader } from "./components/Spinner";
import AppShell from "./components/AppShell";
import Filters, { applyFilters, emptyFilters, periodLabel } from "./components/Filters";
import SortBar from "./components/SortBar";
import Pager from "./components/Pager";
import CustomerExport from "./components/CustomerExport";
import Stats from "./components/Stats";
import DeliveryTable from "./components/DeliveryTable";
import DragScroll from "./components/DragScroll";
import DeliveryForm from "./components/DeliveryForm";
import DeliverySheet, { SHEET_WIDTH } from "./components/DeliverySheet";
import ScanPane from "./components/ScanPane";
import FitSheet from "./components/FitSheet";
import Reports from "./components/Reports";
import CustomersManager from "./components/CustomersManager";
import UsersManager from "./components/UsersManager";
import BackupPage from "./components/BackupPage";
import ImportPage from "./components/ImportPage";
import MonthCheck from "./components/MonthCheck";
import ReviewOld from "./components/ReviewOld";
import CustomerReview from "./components/CustomerReview";
import ProductionPage from "./components/ProductionPage";
import MissingPage from "./components/MissingPage";
import FilesPage from "./components/FilesPage";
import ContactsPage from "./components/ContactsPage";
import AbbreviationsPage from "./components/AbbreviationsPage";
import MarketingPage from "./components/MarketingPage";
import { countNewFiles } from "./lib/filesApi";
import Modal from "./components/Modal";
import PageBanner from "./components/SectionArt";

const TITLES = { marketing: ["navMarketing", "marketingSub"], deliveries: ["navDeliveries", "deliveriesSub"], missing: ["navMissing", "missingSub"], production: ["navProduction", "productionSub"], files: ["navFiles", "filesSub"], contacts: ["navContacts", "contactsSub"], abbreviations: ["navAbbreviations", "abbreviationsSub"], reports: ["reports", "reportsSub"], customers: ["customers", "customersSub"], users: ["users", "usersSub"], backup: ["backup", "backupSub"] };
const card = "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm";

export default function App() {
  const { t, lang, m } = useI18n();
  const { role, email, signOut } = useAuth();
  const { success, error, confirm } = useFeedback();
  const [loading, setLoading] = useState(true);
  const [list, setList] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [msg, setMsg] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  const [page, setPage] = useState("deliveries");
  const [sort, setSort] = useState({ key: "date", dir: "desc" });
  const [pg, setPg] = useState(1);
  const [size, setSize] = useState(25);
  const [modal, setModal] = useState(null); // {type:"view"|"form", delivery}
  const [newFiles, setNewFiles] = useState(0);
  const refreshFiles = useCallback(() => { if (["owner", "admin", "editor"].includes(role)) countNewFiles().then(setNewFiles); }, [role]);
  useEffect(() => { refreshFiles(); window.addEventListener("focus", refreshFiles); const id = setInterval(refreshFiles, 60000); return () => { window.removeEventListener("focus", refreshFiles); clearInterval(id); }; }, [refreshFiles]);
  const [selected, setSelected] = useState(() => new Set());   // ids ticked in the list (admins / owner)

  const reload = useCallback(async () => {
    try { const [d, c] = await Promise.all([fetchDeliveries(), fetchCustomers()]); setList(d); setCustomers(c); setMsg(""); }
    catch { setMsg(t("loadError")); }
    setLoading(false);
  }, [t]);
  useEffect(() => {
    reload();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);

  const custMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const label = useCallback((d) => {
    const c = custMap.get(d.customerId);
    return c ? (lang === "zh" ? c.nameZh || c.nameEn : c.nameEn) : d.buyer;
  }, [custMap, lang]);
  const filtered = useMemo(() => applyFilters(list, filters, customers), [list, filters, customers]);
  const sorted = useMemo(() => sortList(filtered, sort), [filtered, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const curPage = Math.min(pg, pages);
  const shown = sorted.slice((curPage - 1) * size, curPage * size);
  useEffect(() => setPg(1), [filters, sort, size]);
  useEffect(() => setSelected((p) => { const ids = new Set(list.map((d) => d.id)); const n = new Set([...p].filter((id) => ids.has(id))); return n.size === p.size ? p : n; }), [list]);   // forget ids that no longer exist

  // actions work only on ticked deliveries that the current filters show, so nothing hidden is deleted or exported
  const picked = sorted.filter((d) => selected.has(d.id));
  const [exporting, setExporting] = useState(false);
  const manyName = () => fileName(filters, customers, { count: picked.length, total: sorted.length, start: startName(picked, label) });
  const pdfMany = async () => {
    setExporting(true);
    try { await exportPdfMany(picked.map(noNotes), { lang, buyer: label }, manyName().replace(/xlsx$/, "pdf")); success(t("downloaded")); }
    catch { error(t("exportError")); }
    setExporting(false);
  };
  const excelMany = async () => {
    setExporting(true);
    try { await exportCombined(picked, { lang, label, filename: manyName() }); success(t("downloaded")); }
    catch { error(t("exportError")); }
    setExporting(false);
  };
  const close = useCallback(() => setModal(null), []);
  const canDelete = ["owner", "admin"].includes(role);
  const isNew = modal?.type === "form" && !list.some((x) => x.id === modal.delivery.id);
  const newDelivery = () => setModal({ type: "form", delivery: emptyDelivery() });

  const save = async (d) => {
    try { await saveDelivery(d, !list.some((x) => x.id === d.id)); await reload(); close(); success(t("savedOk")); }
    catch (e) { error(e.message === "CONFLICT" ? t("conflict") : t("saveError")); }
  };
  const remove = async (d) => {
    const ok = await confirm({ title: t("deleteTitle"), message: `${t("confirmDelete")}  ${d.orderNo || `${label(d)} ${d.date}`}`, confirmText: t("yesDelete"), danger: true });
    if (!ok) return;
    try { await deleteDelivery(d.id); await reload(); success(t("deletedOk")); }
    catch (e) { error(e.message === "DENIED" ? t("onlyAdmin") : t("saveError")); }
  };
  const fill = (text, n) => text.replace("{0}", n);
  const toggleOne = (id) => setSelected((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const togglePage = (ids, on) => setSelected((p) => { const n = new Set(p); ids.forEach((id) => (on ? n.add(id) : n.delete(id))); return n; });
  const removeMany = async (ids, titleKey, msgKey, twice) => {
    if (!ids.length) return;
    if (!(await confirm({ title: t(titleKey), message: fill(t(msgKey), ids.length), confirmText: t("yesDelete"), danger: true }))) return;
    if (twice && !(await confirm({ title: t("deleteAllAgainTitle"), message: fill(t("deleteAllAgainMsg"), ids.length), confirmText: t("yesDelete"), danger: true }))) return;
    try { const n = await deleteDeliveries(ids); setSelected(new Set()); await reload(); success(`${t("deletedN")}: ${n}`); }
    catch (e) { error(e.message === "DENIED" ? t("onlyAdmin") : t("saveError")); }
  };
  const noNotes = (d) => ({ ...d, notes: "" });   // notes are private: never written into an export
  const download = (fn) => async (d) => {
    try { await fn(noNotes(d), { lang, buyer: label(d) }); success(t("downloaded")); } catch { error(t("exportError")); }
  };
  // single downloads are named Customer_date
  const doExcel = download((d, o) => exportCombined([d], { lang: o.lang, label: () => o.buyer, filename: `${deliveryName(d, o.buyer)}.xlsx` }));
  const doPdf = download((d, o) => exportPdf(d, o, `${deliveryName(d, o.buyer)}.pdf`));

  // a page the role may not open falls back to deliveries
  const allowed = ["users", "backup"].includes(page) ? role === "owner" : ["missing", "production", "files", "contacts", "abbreviations", "marketing"].includes(page) ? ["owner", "admin", "editor"].includes(role) : true;
  const current = allowed ? page : "deliveries";
  const [title, sub] = TITLES[current];

  return (
    <AppShell page={current} onPage={setPage} role={role} email={email} onSignOut={signOut} badges={{ files: newFiles }}>
      {/* page banner: title + the animated scene of the section (production and reports draw their own, because the scene follows the tab) */}
      {!["production", "reports"].includes(current) && (
        <PageBanner art={current} title={t(title)} sub={t(sub)} actionsClass="hidden lg:flex">
          {current === "deliveries" && canDelete && (
            <button onClick={() => setModal({ type: "import" })} className="flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"><Upload size={18} />{t("navImport")}</button>
          )}
          {current === "deliveries" && (
            <button onClick={newDelivery} className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-amber-300"><Plus size={18} />{t("newDelivery")}</button>
          )}
        </PageBanner>
      )}

      {msg && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{msg}</div>}

      {loading && ["deliveries", "missing", "reports", "customers"].includes(current) && <PageLoader />}
      {!loading && current === "deliveries" && (
        <>
          {canDelete && (
            <div className="mb-3 flex justify-end lg:hidden">
              <button onClick={() => setModal({ type: "import" })} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"><Upload size={16} />{t("navImport")}</button>
            </div>
          )}
          <Stats list={filtered} caption={periodLabel(filters, t, m)} />
          <div className={card}>
            <Filters value={filters} onChange={setFilters} customers={customers} list={list} />
            <CustomerExport filtered={filtered.map(noNotes)} label={label} />
            <SortBar sort={sort} onSort={setSort} size={size} onSize={setSize} total={sorted.length} />
            {sorted.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-4 py-2.5 text-sm">
                {picked.length < sorted.length && (
                  <button onClick={() => setSelected(new Set(sorted.map((d) => d.id)))} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">{t("missSelectAll")} ({sorted.length})</button>
                )}
                {picked.length > 0 && <>
                  <span className="font-medium text-slate-700">{picked.length} {t("selectedN")}</span>
                  <button disabled={exporting} onClick={excelMany} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"><FileSpreadsheet size={14} />{t("excel")} ({picked.length})</button>
                  <button disabled={exporting} onClick={pdfMany} className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-700 disabled:opacity-50"><FileText size={14} />{t("pdf")} ({picked.length})</button>
                  {canDelete && <button disabled={exporting} onClick={() => removeMany(picked.map((d) => d.id), "deleteManyTitle", "deleteManyMsg", false)} className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"><Trash2 size={14} />{t("deleteSelected")} ({picked.length})</button>}
                  <button onClick={() => setSelected(new Set())} className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"><X size={14} />{t("clearSel")}</button>
                </>}
                {role === "owner" && (
                  <button disabled={exporting} onClick={() => removeMany(sorted.map((d) => d.id), "deleteAllTitle", "deleteAllMsg", true)} className="ms-auto flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"><Trash2 size={14} />{t("deleteAll")} ({sorted.length})</button>
                )}
              </div>
            )}
            <DeliveryTable list={shown} sort={sort} onSort={setSort} label={label}
              selected={selected} onToggle={toggleOne} onTogglePage={togglePage}
              onView={(d) => setModal({ type: "view", delivery: d })}
              onScan={(d) => setModal({ type: "scan", delivery: d })}
              onEdit={(d) => setModal({ type: "form", delivery: d })}
              onDuplicate={(d) => setModal({ type: "form", delivery: duplicateDelivery(d) })}
              onDelete={canDelete ? remove : null} onExcel={doExcel} onPdf={doPdf} />
            <Pager page={curPage} pages={pages} total={sorted.length} size={size} onPage={setPg} />
          </div>
          {/* floating "new delivery" button on phones / tablets */}
          <button onClick={newDelivery} aria-label={t("newDelivery")}
            className="fixed bottom-20 end-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-sky-600 text-white shadow-lg shadow-sky-600/30 transition active:scale-95 lg:hidden"
            style={{ marginBottom: "env(safe-area-inset-bottom)" }}><Plus size={26} /></button>
        </>
      )}
      {!loading && current === "missing" && <MissingPage list={list} label={label} role={role} onChanged={reload} onEdit={(d) => setModal({ type: "form", delivery: d })} />}
      {!loading && current === "reports" && <Reports list={list} label={label} customers={customers} />}
      {!loading && current === "customers" && <div className={card}><CustomersManager customers={customers} list={list} canDelete={canDelete} onChanged={reload} /></div>}
      {current === "production" && <ProductionPage role={role} customers={customers} onCustomersChanged={reload} />}
      {current === "files" && <FilesPage onChanged={refreshFiles} />}
      {current === "contacts" && <ContactsPage customers={customers} onCustomersChanged={reload} />}
      {current === "abbreviations" && <AbbreviationsPage role={role} />}
      {current === "marketing" && <MarketingPage />}
      {current === "users" && <div className={card}><UsersManager /></div>}
      {current === "backup" && <BackupPage list={list} customers={customers} />}

      {modal?.type === "form" && (
        <Modal size="max-w-7xl" title={isNew ? t("newDelivery") : t("editTitle")} subtitle={[deliveryCode(modal.delivery), modal.delivery.orderNo].filter(Boolean).join(" · ")} onClose={close}>
          <DeliveryForm initial={modal.delivery} onSave={save} onCancel={close} customers={customers} />
        </Modal>
      )}
      {modal?.type === "import" && canDelete && (
        <Modal size="max-w-[96rem]" title={t("navImport")} subtitle={t("importSub")} onClose={close}>
          <div className="min-h-0 flex-1 overflow-auto bg-slate-50 p-3 sm:p-6">
            <div className="mb-4 grid gap-2 sm:grid-cols-4">
              {[["import", t("navImport"), lang === "zh" ? "从 Excel 添加新发货单" : lang === "ar" ? "إضافة تسليمات جديدة من الإكسل" : "Add new deliveries from Excel"],
                ["customer", lang === "zh" ? "按客户核对" : lang === "ar" ? "مراجعة العميل" : "Customer review", lang === "zh" ? "一个客户的所有月份" : lang === "ar" ? "عميل واحد، كل الشهور" : "One customer, all months"],
                ["month", lang === "zh" ? "按月核对" : lang === "ar" ? "مراجعة شهر" : "Check a month", lang === "zh" ? "系统数据对照扫描 PDF" : lang === "ar" ? "المحفوظ مقابل الـ PDF" : "What is saved, against the PDF"],
                ["old", lang === "zh" ? "核对旧单" : lang === "ar" ? "مراجعة القديم" : "Review old", lang === "zh" ? "系统数据对照 Excel" : lang === "ar" ? "المحفوظ مقابل الإكسل" : "What is saved, against Excel"]].map(([k, label, hint]) => {
                const on = (modal.tab || "import") === k;
                return (
                  <button key={k} onClick={() => setModal({ type: "import", tab: k })} className={`rounded-2xl border-2 px-4 py-3 text-start transition ${on ? "border-sky-600 bg-sky-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-sky-300"}`}>
                    <b className="block text-sm">{label}</b><span className={`text-xs ${on ? "text-sky-100" : "text-slate-500"}`}>{hint}</span>
                  </button>
                );
              })}
            </div>
            {modal.tab === "customer" ? <CustomerReview list={list} customers={customers} onSaved={reload} />
              : modal.tab === "month" ? <MonthCheck list={list} customers={customers} onSaved={reload} />
              : modal.tab === "old" ? <ReviewOld list={list} customers={customers} onSaved={reload} />
              : <ImportPage list={list} customers={customers} onSaved={reload} />}
          </div>
        </Modal>
      )}
      {modal?.type === "scan" && (
        <Modal size="max-w-[96rem]" title={t("scanView")} subtitle={[deliveryCode(modal.delivery), modal.delivery.orderNo].filter(Boolean).join(" · ")} onClose={close}>
          <div className="flex min-h-0 flex-1 flex-col overflow-auto lg:h-[80vh] lg:flex-row lg:overflow-hidden">
            <DragScroll className="min-w-0 shrink-0 overflow-auto bg-slate-50 p-3 lg:w-1/2 lg:shrink">
              <FitSheet width={SHEET_WIDTH}><DeliverySheet delivery={modal.delivery} lang={lang} buyer={label(modal.delivery)} /></FitSheet>
            </DragScroll>
            <div className="h-[75vh] shrink-0 border-t border-slate-100 lg:h-auto lg:w-1/2 lg:border-s lg:border-t-0"><ScanPane path={modal.delivery.scanPath} readOnly /></div>
          </div>
        </Modal>
      )}
      {modal?.type === "view" && (
        <Modal size="max-w-6xl" title={t("details")} subtitle={[deliveryCode(modal.delivery), modal.delivery.orderNo].filter(Boolean).join(" · ")} onClose={close}>
          <DragScroll className="min-h-0 flex-1 overflow-auto bg-slate-50 p-3 sm:p-6">
            <FitSheet width={SHEET_WIDTH}><DeliverySheet delivery={modal.delivery} lang={lang} buyer={label(modal.delivery)} /></FitSheet>
          </DragScroll>
          <div className="flex justify-end gap-2 border-t border-slate-100 px-4 py-3 sm:px-6">
            <button onClick={() => doExcel(modal.delivery)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">{t("excel")}</button>
            <button onClick={() => doPdf(modal.delivery)} className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700">{t("pdf")}</button>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
