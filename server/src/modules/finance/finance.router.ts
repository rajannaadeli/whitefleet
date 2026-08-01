import { Router, type Request, type Response } from 'express';
import { requireSupabaseAuth } from '../../middleware/supabaseAuth';
import { prismaClient } from '../../prisma/client';
import { resolveCompanyActor } from '../../lib/resolve-company-scope';
import { stringifyError } from '../../lib/utils';
import { assertCompanyAdmin } from '../auth/auth.service';

export const financeRouter = Router();

// ==========================================
// 1. EXPENSES
// ==========================================

financeRouter.get('/expenses', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    // Let's see if the user is an admin
    const actorUser = await prismaClient.users.findUnique({ where: { id: actor.userId }, select: { email: true } });
    let isAdmin = false;
    try {
      if (actorUser?.email) {
        await assertCompanyAdmin(actorUser.email, actor.companyId);
        isAdmin = true;
      }
    } catch {
      // not an admin
    }

    const where: any = { company_id: actor.companyId };
    if (!isAdmin) {
      where.user_id = actor.userId;
    }

    const expenses = await prismaClient.expenses.findMany({
      where,
      orderBy: { created_at: 'desc' },
      include: {
        users_expenses_user_idTousers: { select: { first_name: true, last_name: true, email: true } },
        users_expenses_approved_byTousers: { select: { first_name: true, last_name: true, email: true } },
      },
    });

    const data = expenses.map((e) => ({
      id: e.id,
      companyId: e.company_id,
      userId: e.user_id ? String(e.user_id) : null,
      userName: e.users_expenses_user_idTousers ? `${e.users_expenses_user_idTousers.first_name || ''} ${e.users_expenses_user_idTousers.last_name || ''}`.trim() || e.users_expenses_user_idTousers.email : 'Unknown',
      category: e.category,
      description: e.description,
      amount: Number(e.amount),
      date: e.date.toISOString().split('T')[0],
      status: e.status,
      receiptUrl: e.receipt_url,
      approvedBy: e.approved_by ? String(e.approved_by) : null,
      approvedByName: e.users_expenses_approved_byTousers ? `${e.users_expenses_approved_byTousers.first_name || ''} ${e.users_expenses_approved_byTousers.last_name || ''}`.trim() : null,
      createdAt: e.created_at?.toISOString(),
    }));

    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.post('/expenses', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const { category, description, amount, date, receiptUrl } = req.body;

    if (!category || !amount || !date) {
      return res.status(400).json({ success: false, error: 'Category, amount, and date are required' });
    }

    const expense = await prismaClient.expenses.create({
      data: {
        company_id: actor.companyId,
        user_id: actor.userId,
        category,
        description,
        amount,
        date: new Date(date),
        receipt_url: receiptUrl,
      },
    });

    return res.status(201).json({ success: true, data: { ...expense, id: expense.id, user_id: String(expense.user_id) } });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.patch('/expenses/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const expense = await prismaClient.expenses.findFirst({
      where: { id: String(req.params.id), company_id: actor.companyId, user_id: actor.userId },
    });

    if (!expense) return res.status(404).json({ success: false, error: 'Expense not found or unauthorized' });
    if (expense.status !== 'pending') return res.status(400).json({ success: false, error: 'Only pending expenses can be edited' });

    const updated = await prismaClient.expenses.update({
      where: { id: String(req.params.id) },
      data: {
        category: req.body.category !== undefined ? req.body.category : expense.category,
        description: req.body.description !== undefined ? req.body.description : expense.description,
        amount: req.body.amount !== undefined ? req.body.amount : expense.amount,
        date: req.body.date ? new Date(req.body.date) : expense.date,
        receipt_url: req.body.receiptUrl !== undefined ? req.body.receiptUrl : expense.receipt_url,
      },
    });

    return res.status(200).json({ success: true, data: { ...updated, id: updated.id, user_id: String(updated.user_id) } });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.delete('/expenses/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const expense = await prismaClient.expenses.findFirst({
      where: { id: String(req.params.id), company_id: actor.companyId },
    });

    if (!expense) return res.status(404).json({ success: false, error: 'Expense not found' });
    
    // Allow if user is owner of the expense or if user is admin
    let isAdmin = false;
    const actorUser = await prismaClient.users.findUnique({ where: { id: actor.userId }, select: { email: true } });
    if (actorUser?.email) {
      try {
        await assertCompanyAdmin(actorUser.email, actor.companyId);
        isAdmin = true;
      } catch {}
    }

    if (expense.user_id !== actor.userId && !isAdmin) {
      return res.status(403).json({ success: false, error: 'Unauthorized to delete this expense' });
    }

    await prismaClient.expenses.delete({ where: { id: String(req.params.id) } });
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.patch('/expenses/:id/approve', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const actorUser = await prismaClient.users.findUnique({ where: { id: actor.userId }, select: { email: true } });
    if (!actorUser?.email) return res.status(401).json({ success: false, error: 'Unauthorized' });
    await assertCompanyAdmin(actorUser.email, actor.companyId);

    const expense = await prismaClient.expenses.findFirst({
      where: { id: String(req.params.id), company_id: actor.companyId },
    });
    if (!expense) return res.status(404).json({ success: false, error: 'Expense not found' });

    await prismaClient.expenses.update({
      where: { id: String(req.params.id) },
      data: { status: 'approved', approved_by: actor.userId },
    });
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.patch('/expenses/:id/reject', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await resolveCompanyActor(req);
    const actorUser = await prismaClient.users.findUnique({ where: { id: actor.userId }, select: { email: true } });
    if (!actorUser?.email) return res.status(401).json({ success: false, error: 'Unauthorized' });
    await assertCompanyAdmin(actorUser.email, actor.companyId);

    const expense = await prismaClient.expenses.findFirst({
      where: { id: String(req.params.id), company_id: actor.companyId },
    });
    if (!expense) return res.status(404).json({ success: false, error: 'Expense not found' });

    await prismaClient.expenses.update({
      where: { id: String(req.params.id) },
      data: { status: 'rejected', approved_by: actor.userId },
    });
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

// ==========================================
// 2. INCOME (Admin Only)
// ==========================================

const requireAdminForFinance = async (req: Request) => {
  const actor = await resolveCompanyActor(req);
  const actorUser = await prismaClient.users.findUnique({ where: { id: actor.userId }, select: { email: true } });
  if (!actorUser?.email) throw new Error('Unauthorized');
  await assertCompanyAdmin(actorUser.email, actor.companyId);
  return actor;
};

financeRouter.get('/income', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const income = await prismaClient.income.findMany({
      where: { company_id: actor.companyId },
      orderBy: { date: 'desc' },
    });
    return res.status(200).json({ success: true, data: income });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.post('/income', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const { source, description, amount, date, category } = req.body;
    if (!source || !amount || !date) return res.status(400).json({ success: false, error: 'Source, amount, and date required' });

    const entry = await prismaClient.income.create({
      data: {
        company_id: actor.companyId,
        source,
        description,
        amount,
        date: new Date(date),
        category,
      },
    });
    return res.status(201).json({ success: true, data: entry });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.patch('/income/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const entry = await prismaClient.income.findFirst({ where: { id: String(req.params.id), company_id: actor.companyId } });
    if (!entry) return res.status(404).json({ success: false, error: 'Not found' });

    const updated = await prismaClient.income.update({
      where: { id: String(req.params.id) },
      data: {
        source: req.body.source !== undefined ? req.body.source : entry.source,
        description: req.body.description !== undefined ? req.body.description : entry.description,
        amount: req.body.amount !== undefined ? req.body.amount : entry.amount,
        date: req.body.date ? new Date(req.body.date) : entry.date,
        category: req.body.category !== undefined ? req.body.category : entry.category,
      },
    });
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.delete('/income/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const entry = await prismaClient.income.findFirst({ where: { id: String(req.params.id), company_id: actor.companyId } });
    if (!entry) return res.status(404).json({ success: false, error: 'Not found' });
    await prismaClient.income.delete({ where: { id: String(req.params.id) } });
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

// ==========================================
// 3. INVOICES (Admin Only)
// ==========================================

financeRouter.get('/invoices', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const invoices = await prismaClient.invoices.findMany({
      where: { company_id: actor.companyId },
      orderBy: { created_at: 'desc' },
    });
    return res.status(200).json({ success: true, data: invoices });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.post('/invoices', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const { invoiceNumber, clientName, clientEmail, items, subtotal, taxRate, total, dueDate } = req.body;
    
    if (!invoiceNumber || !clientName) return res.status(400).json({ success: false, error: 'Invoice number and client name required' });

    const invoice = await prismaClient.invoices.create({
      data: {
        company_id: actor.companyId,
        invoice_number: invoiceNumber,
        client_name: clientName,
        client_email: clientEmail,
        items: items ?? [],
        subtotal,
        tax_rate: taxRate,
        total,
        due_date: dueDate ? new Date(dueDate) : null,
      },
    });
    return res.status(201).json({ success: true, data: invoice });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.patch('/invoices/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const inv = await prismaClient.invoices.findFirst({ where: { id: String(req.params.id), company_id: actor.companyId } });
    if (!inv) return res.status(404).json({ success: false, error: 'Not found' });

    const updated = await prismaClient.invoices.update({
      where: { id: String(req.params.id) },
      data: {
        invoice_number: req.body.invoiceNumber !== undefined ? req.body.invoiceNumber : inv.invoice_number,
        client_name: req.body.clientName !== undefined ? req.body.clientName : inv.client_name,
        client_email: req.body.clientEmail !== undefined ? req.body.clientEmail : inv.client_email,
        items: req.body.items !== undefined ? req.body.items : (inv.items as any),
        subtotal: req.body.subtotal !== undefined ? req.body.subtotal : inv.subtotal,
        tax_rate: req.body.taxRate !== undefined ? req.body.taxRate : inv.tax_rate,
        total: req.body.total !== undefined ? req.body.total : inv.total,
        due_date: req.body.dueDate ? new Date(req.body.dueDate) : inv.due_date,
      },
    });
    return res.status(200).json({ success: true, data: updated });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.delete('/invoices/:id', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const inv = await prismaClient.invoices.findFirst({ where: { id: String(req.params.id), company_id: actor.companyId } });
    if (!inv) return res.status(404).json({ success: false, error: 'Not found' });
    await prismaClient.invoices.delete({ where: { id: String(req.params.id) } });
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.patch('/invoices/:id/send', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const inv = await prismaClient.invoices.findFirst({ where: { id: String(req.params.id), company_id: actor.companyId } });
    if (!inv) return res.status(404).json({ success: false, error: 'Not found' });
    
    await prismaClient.invoices.update({
      where: { id: String(req.params.id) },
      data: { status: 'sent', sent_at: new Date() },
    });
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

financeRouter.patch('/invoices/:id/paid', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const inv = await prismaClient.invoices.findFirst({ where: { id: String(req.params.id), company_id: actor.companyId } });
    if (!inv) return res.status(404).json({ success: false, error: 'Not found' });
    
    await prismaClient.invoices.update({
      where: { id: String(req.params.id) },
      data: { status: 'paid', paid_at: new Date() },
    });
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});

// ==========================================
// 4. SUMMARY
// ==========================================

financeRouter.get('/summary', requireSupabaseAuth, async (req: Request, res: Response) => {
  try {
    const actor = await requireAdminForFinance(req);
    const fromStr = req.query.from as string;
    const toStr = req.query.to as string;

    const dateFilter: any = {};
    if (fromStr) dateFilter.gte = new Date(fromStr);
    if (toStr) dateFilter.lte = new Date(toStr);

    const expensesQuery: any = { company_id: actor.companyId, status: 'approved' };
    if (Object.keys(dateFilter).length > 0) expensesQuery.date = dateFilter;

    const incomeQuery: any = { company_id: actor.companyId };
    if (Object.keys(dateFilter).length > 0) incomeQuery.date = dateFilter;

    const [expenses, income] = await Promise.all([
      prismaClient.expenses.findMany({ where: expensesQuery }),
      prismaClient.income.findMany({ where: incomeQuery })
    ]);

    const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
    const totalIncome = income.reduce((sum, i) => sum + Number(i.amount), 0);
    const netProfit = totalIncome - totalExpenses;

    const expensesByCategory = expenses.reduce((acc: Record<string, number>, e) => {
      acc[e.category] = (acc[e.category] || 0) + Number(e.amount);
      return acc;
    }, {});

    const incomeBySource = income.reduce((acc: Record<string, number>, i) => {
      const src = i.category || i.source || 'Other';
      acc[src] = (acc[src] || 0) + Number(i.amount);
      return acc;
    }, {});

    return res.status(200).json({
      success: true,
      data: {
        totalIncome,
        totalExpenses,
        netProfit,
        expensesByCategory,
        incomeBySource
      }
    });
  } catch (error) {
    return res.status(400).json({ success: false, error: stringifyError(error) });
  }
});
