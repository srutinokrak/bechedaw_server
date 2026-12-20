import type { Db } from "mongodb";
import { userIdFilter } from "../user/user.module.js";
import { analyticsModule } from "./analytics.module.js";

type StatusCount = { _id: string; count: number };
type MonthlyCount = { month: string; count: number };
type MonthlyOrders = { month: string; orders: number; revenue: number };
type OrderDashboardRow = {
  _id: unknown;
  buyerId: string;
  sellerId: string;
  listingId: string;
  amount: number;
  status: string;
  paymentStatus: string;
  shippingAddress: string;
  createdAt: Date;
  updatedAt: Date;
  listing?: { title: string; images?: string[] } | null;
  buyer?: { name: string; email: string } | null;
  seller?: { name: string; email: string } | null;
};

function sixMonthStart(): Date {
  const date = new Date();
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 5, 1));
}

function getCount(counts: StatusCount[], status: string): number {
  return counts.find((item) => item._id === status)?.count ?? 0;
}

export async function getBuyerDashboardAnalytics(db: Db, userId: string) {
  const orders = analyticsModule.orders(db);
  const reviews = analyticsModule.reviews(db);
  const users = analyticsModule.users(db);
  const sixMonthsAgo = sixMonthStart();

  const [orderFacets, recentReviews, userStats] = await Promise.all([
    orders
      .aggregate<{
        totals: Array<{ totalOrders: number; amountSpent: number }>;
        monthlyOrders: MonthlyOrders[];
        recentOrders: OrderDashboardRow[];
      }>([
        { $match: { buyerId: userId } },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  totalOrders: { $sum: 1 },
                  amountSpent: {
                    $sum: {
                      $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
                    },
                  },
                },
              },
              { $project: { _id: 0, totalOrders: 1, amountSpent: 1 } },
            ],
            monthlyOrders: [
              { $match: { createdAt: { $gte: sixMonthsAgo } } },
              {
                $group: {
                  _id: {
                    $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" },
                  },
                  orders: { $sum: 1 },
                  revenue: {
                    $sum: {
                      $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
                    },
                  },
                },
              },
              { $project: { _id: 0, month: "$_id", orders: 1, revenue: 1 } },
              { $sort: { month: 1 } },
            ],
            recentOrders: [
              { $sort: { createdAt: -1 } },
              { $limit: 5 },
              {
                $lookup: {
                  from: "listings",
                  let: { listingId: "$listingId" },
                  pipeline: [
                    { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$listingId"] } } },
                    { $project: { title: 1, images: 1 } },
                  ],
                  as: "listing",
                },
              },
              { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
              {
                $lookup: {
                  from: "users",
                  let: { sellerId: "$sellerId" },
                  pipeline: [
                    { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$sellerId"] } } },
                    { $project: { name: 1, email: 1 } },
                  ],
                  as: "seller",
                },
              },
              { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
              {
                $project: {
                  buyerId: 1,
                  sellerId: 1,
                  listingId: 1,
                  amount: 1,
                  status: 1,
                  paymentStatus: 1,
                  shippingAddress: 1,
                  createdAt: 1,
                  updatedAt: 1,
                  listing: 1,
                  seller: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    reviews
      .aggregate<{
        _id: unknown;
        orderId: string;
        sellerId: string;
        listingId: string;
        rating: number;
        comment: string;
        createdAt: Date;
        listing?: { title: string } | null;
        seller?: { name: string } | null;
      }>([
        { $match: { reviewerId: userId } },
        { $sort: { createdAt: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: "listings",
            let: { listingId: "$listingId" },
            pipeline: [
              { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$listingId"] } } },
              { $project: { title: 1 } },
            ],
            as: "listing",
          },
        },
        { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
        {
          $lookup: {
            from: "users",
            let: { sellerId: "$sellerId" },
            pipeline: [
              { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$sellerId"] } } },
              { $project: { name: 1 } },
            ],
            as: "seller",
          },
        },
        { $unwind: { path: "$seller", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            orderId: 1,
            sellerId: 1,
            listingId: 1,
            rating: 1,
            comment: 1,
            createdAt: 1,
            listing: 1,
            seller: 1,
          },
        },
      ])
      .toArray(),
    users
      .aggregate<{ wishlistCount: number }>([
        { $match: userIdFilter(userId) },
        {
          $project: {
            _id: 0,
            wishlistCount: {
              $cond: [{ $isArray: "$wishlist" }, { $size: "$wishlist" }, 0],
            },
          },
        },
      ])
      .next(),
  ]);

  const facets = orderFacets[0];
  const totals = facets?.totals[0];
  return {
    totalOrders: totals?.totalOrders ?? 0,
    amountSpent: totals?.amountSpent ?? 0,
    wishlistCount: userStats?.wishlistCount ?? 0,
    monthlyOrders: facets?.monthlyOrders ?? [],
    recentOrders: facets?.recentOrders ?? [],
    recentReviews,
  };
}

export async function getSellerDashboardAnalytics(db: Db, sellerId: string) {
  const sixMonthsAgo = sixMonthStart();
  const [listingFacets, orderFacets] = await Promise.all([
    analyticsModule
      .listings(db)
      .aggregate<{
        statusCounts: StatusCount[];
        monthlyListings: MonthlyCount[];
      }>([
        { $match: { sellerId } },
        {
          $facet: {
            statusCounts: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
            monthlyListings: [
              { $match: { createdAt: { $gte: sixMonthsAgo } } },
              {
                $group: {
                  _id: {
                    $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" },
                  },
                  count: { $sum: 1 },
                },
              },
              { $project: { _id: 0, month: "$_id", count: 1 } },
              { $sort: { month: 1 } },
            ],
          },
        },
      ])
      .toArray(),
    analyticsModule
      .orders(db)
      .aggregate<{
        totals: Array<{
          totalOrders: number;
          revenue: number;
          pendingShipments: number;
        }>;
        monthlyRevenue: Array<{ month: string; revenue: number }>;
        recentOrders: OrderDashboardRow[];
      }>([
        { $match: { sellerId } },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  totalOrders: { $sum: 1 },
                  revenue: {
                    $sum: {
                      $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
                    },
                  },
                  pendingShipments: {
                    $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] },
                  },
                },
              },
              { $project: { _id: 0, totalOrders: 1, revenue: 1, pendingShipments: 1 } },
            ],
            monthlyRevenue: [
              {
                $match: {
                  createdAt: { $gte: sixMonthsAgo },
                  paymentStatus: "paid",
                },
              },
              {
                $group: {
                  _id: {
                    $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" },
                  },
                  revenue: { $sum: "$amount" },
                },
              },
              { $project: { _id: 0, month: "$_id", revenue: 1 } },
              { $sort: { month: 1 } },
            ],
            recentOrders: [
              { $sort: { createdAt: -1 } },
              { $limit: 5 },
              {
                $lookup: {
                  from: "listings",
                  let: { listingId: "$listingId" },
                  pipeline: [
                    { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$listingId"] } } },
                    { $project: { title: 1, images: 1 } },
                  ],
                  as: "listing",
                },
              },
              { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
              {
                $lookup: {
                  from: "users",
                  let: { buyerId: "$buyerId" },
                  pipeline: [
                    { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$buyerId"] } } },
                    { $project: { name: 1, email: 1 } },
                  ],
                  as: "buyer",
                },
              },
              { $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true } },
              {
                $project: {
                  buyerId: 1,
                  sellerId: 1,
                  listingId: 1,
                  amount: 1,
                  status: 1,
                  paymentStatus: 1,
                  shippingAddress: 1,
                  createdAt: 1,
                  updatedAt: 1,
                  listing: 1,
                  buyer: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
  ]);

  const listings = listingFacets[0];
  const orders = orderFacets[0];
  const listingCounts = listings?.statusCounts ?? [];
  const orderTotals = orders?.totals[0];
  return {
    listings: {
      active: getCount(listingCounts, "active") + getCount(listingCounts, "approved"),
      pending: getCount(listingCounts, "pending"),
      sold: getCount(listingCounts, "sold"),
      total: listingCounts.reduce((total, item) => total + item.count, 0),
    },
    totalOrders: orderTotals?.totalOrders ?? 0,
    revenue: orderTotals?.revenue ?? 0,
    pendingShipments: orderTotals?.pendingShipments ?? 0,
    monthlyListings: listings?.monthlyListings ?? [],
    monthlyRevenue: orders?.monthlyRevenue ?? [],
    recentOrders: orders?.recentOrders ?? [],
  };
}

export async function getAdminDashboardAnalytics(db: Db) {
  const sixMonthsAgo = sixMonthStart();
  const [users, listingFacets, orderFacets, applicationFacets] = await Promise.all([
    analyticsModule
      .users(db)
      .aggregate<{
        totals: Array<{
          totalUsers: number;
          totalSellers: number;
          pendingSellers: number;
          approvedSellers: number;
        }>;
      }>([
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  totalUsers: { $sum: 1 },
                  totalSellers: {
                    $sum: { $cond: [{ $eq: ["$role", "seller"] }, 1, 0] },
                  },
                  pendingSellers: {
                    $sum: {
                      $cond: [
                        { $and: [{ $eq: ["$role", "seller"] }, { $eq: ["$sellerStatus", "pending"] }] },
                        1,
                        0,
                      ],
                    },
                  },
                  approvedSellers: {
                    $sum: {
                      $cond: [
                        { $and: [{ $eq: ["$role", "seller"] }, { $eq: ["$sellerStatus", "approved"] }] },
                        1,
                        0,
                      ],
                    },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  totalUsers: 1,
                  totalSellers: 1,
                  pendingSellers: 1,
                  approvedSellers: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    analyticsModule
      .listings(db)
      .aggregate<{
        totals: Array<{ totalListings: number }>;
        statusCounts: StatusCount[];
        monthlyListings: MonthlyCount[];
        popularCategories: Array<{ categoryId: string; name: string | null; count: number }>;
      }>([
        {
          $facet: {
            totals: [
              { $count: "totalListings" },
            ],
            statusCounts: [{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { _id: 1 } }],
            monthlyListings: [
              { $match: { createdAt: { $gte: sixMonthsAgo } } },
              {
                $group: {
                  _id: {
                    $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" },
                  },
                  count: { $sum: 1 },
                },
              },
              { $project: { _id: 0, month: "$_id", count: 1 } },
              { $sort: { month: 1 } },
            ],
            popularCategories: [
              { $match: { status: { $in: ["active", "approved"] }, isActive: { $ne: false } } },
              { $group: { _id: "$categoryId", count: { $sum: 1 } } },
              { $sort: { count: -1, _id: 1 } },
              { $limit: 6 },
              {
                $lookup: {
                  from: "categories",
                  let: { categoryId: "$_id" },
                  pipeline: [
                    { $match: { $expr: { $eq: [{ $toString: "$_id" }, "$$categoryId"] } } },
                    { $project: { name: 1 } },
                  ],
                  as: "category",
                },
              },
              { $unwind: { path: "$category", preserveNullAndEmptyArrays: true } },
              {
                $project: {
                  _id: 0,
                  categoryId: "$_id",
                  name: { $ifNull: ["$category.name", null] },
                  count: 1,
                },
              },
            ],
          },
        },
      ])
      .toArray(),
    analyticsModule
      .orders(db)
      .aggregate<{
        totals: Array<{ totalOrders: number; revenue: number }>;
        monthlyOrders: MonthlyCount[];
        monthlyRevenue: Array<{ month: string; revenue: number }>;
      }>([
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  totalOrders: { $sum: 1 },
                  revenue: {
                    $sum: {
                      $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
                    },
                  },
                },
              },
              { $project: { _id: 0, totalOrders: 1, revenue: 1 } },
            ],
            monthlyOrders: [
              { $match: { createdAt: { $gte: sixMonthsAgo } } },
              {
                $group: {
                  _id: {
                    $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" },
                  },
                  count: { $sum: 1 },
                },
              },
              { $project: { _id: 0, month: "$_id", count: 1 } },
              { $sort: { month: 1 } },
            ],
            monthlyRevenue: [
              { $match: { createdAt: { $gte: sixMonthsAgo }, paymentStatus: "paid" } },
              {
                $group: {
                  _id: {
                    $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" },
                  },
                  revenue: { $sum: "$amount" },
                },
              },
              { $project: { _id: 0, month: "$_id", revenue: 1 } },
              { $sort: { month: 1 } },
            ],
          },
        },
      ])
      .toArray(),
    analyticsModule
      .sellerApplications(db)
      .aggregate<{
        statusCounts: StatusCount[];
        monthlyStatuses: Array<{ month: string; status: string; count: number }>;
      }>([
        {
          $facet: {
            statusCounts: [{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { _id: 1 } }],
            monthlyStatuses: [
              { $match: { createdAt: { $gte: sixMonthsAgo } } },
              {
                $group: {
                  _id: {
                    month: {
                      $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" },
                    },
                    status: "$status",
                  },
                  count: { $sum: 1 },
                },
              },
              {
                $project: {
                  _id: 0,
                  month: "$_id.month",
                  status: "$_id.status",
                  count: 1,
                },
              },
              { $sort: { month: 1, status: 1 } },
            ],
          },
        },
      ])
      .toArray(),
  ]);

  const userTotals = users[0]?.totals[0];
  const listings = listingFacets[0];
  const orderTotals = orderFacets[0]?.totals[0];
  const applicationData = applicationFacets[0];
  const listingStatuses = listings?.statusCounts ?? [];
  const applicationStatuses = applicationData?.statusCounts ?? [];

  return {
    totalUsers: userTotals?.totalUsers ?? 0,
    totalSellers: userTotals?.totalSellers ?? 0,
    pendingSellers: userTotals?.pendingSellers ?? 0,
    approvedSellers: userTotals?.approvedSellers ?? 0,
    totalListings: listings?.totals[0]?.totalListings ?? 0,
    listingStatuses: {
      active: getCount(listingStatuses, "active") + getCount(listingStatuses, "approved"),
      pending: getCount(listingStatuses, "pending"),
      sold: getCount(listingStatuses, "sold"),
      rejected: getCount(listingStatuses, "rejected"),
    },
    totalOrders: orderTotals?.totalOrders ?? 0,
    totalRevenue: orderTotals?.revenue ?? 0,
    monthlyListings: listings?.monthlyListings ?? [],
    monthlyOrders: orderFacets[0]?.monthlyOrders ?? [],
    monthlyRevenue: orderFacets[0]?.monthlyRevenue ?? [],
    popularCategories: listings?.popularCategories ?? [],
    sellerApplications: {
      pending: getCount(applicationStatuses, "pending"),
      statusCounts: applicationStatuses,
      monthlyStatuses: applicationData?.monthlyStatuses ?? [],
    },
  };
}
