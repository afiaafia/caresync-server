import type { RequestHandler } from "express";

import { AppError } from "../../lib/errors.js";
import SupportTicketModel from "./support-ticket.model.js";
import type {
  CreateSupportTicketInput,
  SupportTicketListQuery,
} from "./support.validation.js";

export const createSupportTicket: RequestHandler = async (req, res, next) => {
  try {
    const input = res.locals.validated as CreateSupportTicketInput;
    const recentSubmissions = await SupportTicketModel.countDocuments({
      email: input.email.toLowerCase(),
      createdAt: { $gte: new Date(Date.now() - 60 * 60 * 1000) },
    });
    if (recentSubmissions >= 3) {
      next(new AppError(429, "Too many support requests. Try again later."));
      return;
    }
    const ticket = await SupportTicketModel.create(input);
    res.status(201).json({
      success: true,
      message: "Your support request has been received",
      data: { id: ticket.id, createdAt: ticket.createdAt },
    });
  } catch (error) {
    next(error);
  }
};

export const listSupportTickets: RequestHandler = async (_req, res, next) => {
  try {
    const query = res.locals.validated as SupportTicketListQuery;
    const filter = query.status ? { status: query.status } : {};
    const [data, total] = await Promise.all([
      SupportTicketModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean(),
      SupportTicketModel.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        pages: Math.ceil(total / query.limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateSupportTicket: RequestHandler = async (req, res, next) => {
  try {
    const { ticketId } = res.locals.validatedParams as { ticketId: string };
    const { status } = res.locals.validatedBody as {
      status: "open" | "in_progress" | "resolved";
    };
    const ticket = await SupportTicketModel.findByIdAndUpdate(
      ticketId,
      { $set: { status } },
      { returnDocument: "after", runValidators: true },
    ).lean();
    if (!ticket) {
      next(new AppError(404, "Support request not found"));
      return;
    }

    res.status(200).json({
      success: true,
      message: "Support request updated",
      data: ticket,
    });
  } catch (error) {
    next(error);
  }
};
