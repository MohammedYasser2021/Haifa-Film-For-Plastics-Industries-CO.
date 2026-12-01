// texts of the new screens: Dashboard, Payments (receivables) and Batch traceability  (English / Chinese)
export const pay = {
  en: {
    navDashboard: "Dashboard", dashboardSub: "Sales, receivables and today's production at a glance.",
    navPayments: "Payments", paymentsSub: "Who owes what: balances, payments, aging and statements.",
    navTrace: "Traceability", traceSub: "Which production batch went to which customer.",

    // ---- payments ----
    pay_unpaid: "Unpaid", pay_partial: "Partial", pay_paid: "Paid", pay_paid_s: "Paid", pay_allStatuses: "All payments", pay_status: "Payment", pay_dayShort: "d", pay_days: "days",
    pay_overdue: "Overdue", pay_outstanding: "Outstanding balance", pay_customersOwing: "customers owing", pay_collectedMonth: "Collected this month",
    pay_balances: "Customer balances", pay_agingTab: "Overdue (aging)", pay_log: "Payments log", pay_searchCustomer: "Search customer",
    pay_billed: "Delivered", pay_paidTotal: "Paid", pay_balance: "Balance", pay_credit: "Credit", pay_remaining: "Still owed", pay_age: "Age", pay_oldest: "Oldest (days)",
    pay_add: "Record payment", pay_edit: "Edit payment", pay_record: "Record payment", pay_saved: "Payment saved", pay_deleteTitle: "Delete payment",
    pay_amount: "Amount received", pay_date: "Payment date", pay_method: "Method", pay_reference: "Reference", pay_referenceHint: "Cheque / transfer number", pay_applyTo: "Apply to", pay_applyAuto: "Automatic - oldest unpaid first",
    pay_applyHint: "A payment linked to a delivery is applied to it first. Everything else is applied to the customer's oldest unpaid deliveries (same currency).",
    pay_owedNow: "The customer owes", pay_fillAll: "Use full balance",
    pay_m_cash: "Cash", pay_m_transfer: "Bank transfer", pay_m_cheque: "Cheque", pay_m_other: "Other",
    pay_needCustomer: "Choose or type the customer.", pay_needAmount: "Enter an amount greater than zero.", pay_needDate: "Choose the payment date.",
    pay_noBalances: "No customer owes anything. 🎉", pay_noOverdue: "Nothing is overdue.", pay_noPayments: "No payments recorded yet.",
    pay_onlyAdmin: "Only admins can change or delete payments.",
    pay_statement: "Statement of account", pay_statementPdf: "Statement PDF", pay_sendStatement: "Send to customer", pay_doc: "Document", pay_debit: "Delivered", pay_delivery: "Delivery",
    pay_setup: "The payments tables are not set up yet. Run the file payments-and-trace-setup.sql once in Supabase (SQL Editor), then reload.",

    // ---- dashboard ----
    dash_today: "Today", dash_salesMonth: "Sales this month", dash_lastMonth: "Last month (full)", dash_sameDays: "Last month, same days",
    dash_todayProd: "today", dash_noEntryToday: "Nothing entered today.", dash_monthVsLast: "This month vs last month (cumulative)", dash_last12: "Sales, last 12 months",
    dash_top5: "Top 5 customers", dash_aging: "Receivables by age", dash_openPayments: "Payments", dash_prod14: "Production, last 14 days", dash_day: "Day", dash_deliveries: "overdue deliveries",

    // ---- traceability ----
    tr_title: "Production batches (traceability)", tr_add: "Link batch", tr_hint: "Link the production batches this delivery was made from. If a customer complains, you can see exactly which customers received the same batch.",
    tr_search: "Search code, plan no., customer, spec…", tr_allStages: "All stages", tr_onlyBuyer: "Only this buyer", tr_none: "No batches found.", tr_useTyped: "Use the code",
    tr_manual: "Code typed by hand (not found in production)", tr_notePlaceholder: "Note (optional) - which rolls / how many", tr_loadError: "Could not load the production batches.",
    tr_changed: "The production record changed after this link was made. Check that it is still the right batch.", tr_saveError: "The delivery was saved, but its batch links could not be saved. Open it and try again.",
    tr_setup: "The traceability table is not set up yet. Run the file payments-and-trace-setup.sql once in Supabase (SQL Editor), then reload.",
    tr_pageHint: "Batch codes: BL = film blowing, PR = printing, CT = coating, then the date (yymmdd) and the number of the row / batch on that day. Click a batch to see who received it.",
    tr_searchAll: "Search batch code, plan no., customer, spec or order no.", tr_shipped: "Shipped", tr_unshipped: "Not shipped", tr_batch: "Batch", tr_what: "What", tr_customers: "Delivered to",
    tr_notShipped: "Not shipped yet", tr_notShippedLong: "This batch is not linked to any delivery yet.", tr_wentTo: "Delivered to", tr_affected: "Affected deliveries", tr_exportAffected: "Export affected customers",
    tr_plan: "Plan no.", tr_film: "Film type", tr_note: "Note",
  },
  zh: {
    navDashboard: "总览", dashboardSub: "销售、应收账款和今日生产一目了然。",
    navPayments: "收款", paymentsSub: "客户欠款、收款记录、账龄与对账单。",
    navTrace: "批次追溯", traceSub: "哪个生产批次发给了哪个客户。",

    pay_unpaid: "未付", pay_partial: "部分付款", pay_paid: "已付", pay_paid_s: "已付清", pay_allStatuses: "全部", pay_status: "收款状态", pay_dayShort: "天", pay_days: "天",
    pay_overdue: "逾期", pay_outstanding: "应收余额", pay_customersOwing: "个客户欠款", pay_collectedMonth: "本月已收",
    pay_balances: "客户余额", pay_agingTab: "逾期账龄", pay_log: "收款记录", pay_searchCustomer: "搜索客户",
    pay_billed: "发货金额", pay_paidTotal: "已收", pay_balance: "余额", pay_credit: "预收", pay_remaining: "未收", pay_age: "账龄", pay_oldest: "最长账龄（天）",
    pay_add: "登记收款", pay_edit: "编辑收款", pay_record: "登记收款", pay_saved: "收款已保存", pay_deleteTitle: "删除收款",
    pay_amount: "收款金额", pay_date: "收款日期", pay_method: "方式", pay_reference: "参考号", pay_referenceHint: "支票 / 转账单号", pay_applyTo: "核销到", pay_applyAuto: "自动：先核销最早未付的",
    pay_applyHint: "指定了发货单的收款会先核销该发货单。其余金额按先进先出核销该客户（同币种）最早的未付发货单。",
    pay_owedNow: "客户当前欠款", pay_fillAll: "填入全部余额",
    pay_m_cash: "现金", pay_m_transfer: "转账", pay_m_cheque: "支票", pay_m_other: "其他",
    pay_needCustomer: "请选择或输入客户。", pay_needAmount: "请输入大于 0 的金额。", pay_needDate: "请选择收款日期。",
    pay_noBalances: "没有客户欠款。🎉", pay_noOverdue: "没有逾期款项。", pay_noPayments: "还没有收款记录。",
    pay_onlyAdmin: "只有管理员可以修改或删除收款。",
    pay_statement: "客户对账单", pay_statementPdf: "对账单 PDF", pay_sendStatement: "发送给客户", pay_doc: "单据", pay_debit: "发货", pay_delivery: "发货",
    pay_setup: "收款数据表尚未创建。请在 Supabase（SQL Editor）运行一次 payments-and-trace-setup.sql，然后刷新。",

    dash_today: "今天", dash_salesMonth: "本月销售", dash_lastMonth: "上月（全月）", dash_sameDays: "上月同期",
    dash_todayProd: "今日", dash_noEntryToday: "今天还没有录入。", dash_monthVsLast: "本月与上月对比（累计）", dash_last12: "近 12 个月销售",
    dash_top5: "前 5 名客户", dash_aging: "应收账款账龄", dash_openPayments: "收款", dash_prod14: "近 14 天生产", dash_day: "日", dash_deliveries: "张逾期发货单",

    tr_title: "生产批次（追溯）", tr_add: "关联批次", tr_hint: "关联此发货单所用的生产批次。如果客户投诉，可以立即查出同一批次还发给了哪些客户。",
    tr_search: "搜索批次号、计划单号、客户、规格…", tr_allStages: "全部工序", tr_onlyBuyer: "仅此买家", tr_none: "没有找到批次。", tr_useTyped: "使用编号",
    tr_manual: "手动输入的编号（生产记录中未找到）", tr_notePlaceholder: "备注（选填）- 哪几卷 / 数量", tr_loadError: "无法加载生产批次。",
    tr_changed: "关联之后，该生产记录被修改过。请确认它仍是正确的批次。", tr_saveError: "发货单已保存，但批次关联保存失败。请打开后重试。",
    tr_setup: "批次追溯数据表尚未创建。请在 Supabase（SQL Editor）运行一次 payments-and-trace-setup.sql，然后刷新。",
    tr_pageHint: "批次号：BL = 吹塑，PR = 印刷，CT = 涂布，后面是日期（年月日）和当天的行 / 批次序号。点击批次查看发给了谁。",
    tr_searchAll: "搜索批次号、计划单号、客户、规格或订单号", tr_shipped: "已发货", tr_unshipped: "未发货", tr_batch: "批次", tr_what: "内容", tr_customers: "发往",
    tr_notShipped: "尚未发货", tr_notShippedLong: "该批次尚未关联任何发货单。", tr_wentTo: "发往", tr_affected: "受影响的发货单", tr_exportAffected: "导出受影响客户",
    tr_plan: "计划单号", tr_film: "膜类型", tr_note: "备注",
  },
};
