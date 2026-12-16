import type { Prisma } from "../../generated/prisma/client";
import prisma from "../config/prisma-client.config";
import GroupRole from "../enums/group-role";
import GroupStatusRequest from "../enums/group-status-requests";
import postStatus from "../enums/post-status";

class OwnershipTransferTargetMissingError extends Error {}

interface ICreateGroup {
  name: string;
  ownerId: number;
  optional?: {
    description?: string;
    rules?: string;
    isOpen?: boolean;
    isPrivate?: boolean;
  };
  cover?: {
    publicId: string;
    fileName: string;
    filePath: string;
  };
}

class GroupRepository {
  // group table
  async createGroup(data: ICreateGroup) {
    const groupData: Prisma.GroupCreateInput = {
      name: data.name,
      description: data.optional?.description,
      rules: data.optional?.rules,
      isOpen: data.optional?.isOpen,
      isPrivate: data.optional?.isPrivate,
    };

    if (data.cover) {
      groupData.cover = {
        create: {
          publicId: data.cover.publicId,
          fileName: data.cover.fileName,
          filePath: data.cover.filePath,
        },
      };
    }

    groupData.members = {
      create: {
        userId: data.ownerId,
        role: GroupRole.owner,
      },
    };
    return await prisma.group.create({
      data: groupData,
      include: { members: true, cover: true },
    });
  }

  async getGroup(groupId: number) {
    return await prisma.group.findUnique({
      where: { id: groupId },
    });
  }
  async getGroupDetails(groupId: number) {
    return await prisma.group.findUnique({
      where: { id: groupId },
      include: {
        members: {
          where: { role: { in: [GroupRole.owner, GroupRole.admin] } },
          select: {
            role: true,
            user: {
              select: {
                id: true,
                name: true,
                image: {
                  select: {
                    filePath: true,
                  },
                },
              },
            },
          },
        },
        _count: {
          select: {
            members: true,
            posts: {
              where: { status: postStatus.approved },
            },
          },
        },
        cover: {
          select: {
            publicId: true,
            fileName: true,
            filePath: true,
          },
        },
      },
    });
  }

  async requestJoinToGroup(groupId: number, userId: number) {
    return await prisma.groupJoinRequest.create({
      data: {
        groupId,
        userId,
      },
    });
  }

  async getRequestJoinById(requestId: number) {
    const request = await prisma.groupJoinRequest.findUnique({
      where: { id: requestId },
      select: {
        groupId: true,
        userId: true,
        status: true,
        actor: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
    return request;
  }

  async thisUserRequestToJoin(groupId: number, userId: number) {
    return await prisma.groupJoinRequest.findFirst({
      where: {
        groupId,
        userId,
      },
    });
  }

  async leave(groupId: number, userId: number) {
    return await prisma.membersOfGroup.updateMany({
      where: {
        groupId,
        userId,
      },
      data: {
        leavedAt: new Date(),
      },
    });
  }
  
  async listPosts(
    groupId: number,
    status?: postStatus,
    limit: number = 10,
    cursor?: number,
  ) {
    return await prisma.post.findMany({
      take: limit,
      ...(cursor !== undefined
        ? {
            skip: 1,
            cursor: {
              id: cursor,
            },
          }
        : {}),
      where: {
        groupId: groupId,
        status: status ? status : postStatus.approved,
        deletedAt: null,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
  }

  async acceptGroupRequest(
    requestId: number,
    groupId: number,
    userId: number,
    actorId: number,
  ) {
    return await prisma.$transaction([
      prisma.groupJoinRequest.update({
        where: { id: requestId },
        data: {
          status: GroupStatusRequest.accepted,
          actedById: actorId,
          actedAt: new Date(),
        },
      }),
      prisma.membersOfGroup.create({
        data: {
          groupId,
          userId,
          role: GroupRole.member,
        },
      }),
    ]);
  }

  async rejectGroupRequest(requestId: number, actorId: number) {
    return await prisma.groupJoinRequest.update({
      where: { id: requestId },
      data: {
        status: GroupStatusRequest.rejected,
        actedById: actorId,
        actedAt: new Date(),
      },
    });
  }

  async cancelGroupRequest(requestId: number) {
    return await prisma.groupJoinRequest.delete({
      where: {
        id: requestId,
      },
    });
  }

  async getMyGroupIds(userId: number): Promise<number[]> {
    const groups = await prisma.membersOfGroup.findMany({
      where: {
        userId,
        leavedAt: null,
      },
      select: {
        groupId: true,
      },
    });
    return groups.map((group) => group.groupId);
  }

  async thisUserIsMember(groupId: number, userId: number) {
    return await prisma.membersOfGroup.findFirst({
      where: {
        groupId: groupId,
        userId: userId,
        leavedAt: null,
      },
    });
  }

  async addUser(groupId: number, userId: number) {
    return await prisma.membersOfGroup.create({
      data: {
        groupId,
        userId,
        role: GroupRole.member,
      },
    });
  }

  async listRequestsJoinToGroup(groupId: number) {
    const requests = await prisma.groupJoinRequest.findMany({
      where: {
        groupId,
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        actor: {
          select: {
            id: true,
            name: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            image: {
              select: {
                filePath: true,
              },
            },
          },
        },
      },
    });
    return requests.map((req) => {
      const isPending = req.status === GroupStatusRequest.pending;
      return {
        requestId: req.id,
        requesterId: req.user.id,
        requesterName: req.user.name,
        status: req.status,
        createdAt: req.createdAt,
        avatar: req.user.image?.filePath || null,
        actorId: isPending ? null : req.actor?.id,
        actorName: isPending ? null : req.actor?.name,
        actedAt: isPending ? null : req.actedAt,
      };
    });
  }

  async getMember(groupId: number, userId: number) {
    return await prisma.membersOfGroup.findFirst({
      where: {
        groupId,
        userId,
        leavedAt: null,
      },
      select: {
        role: true,
      },
    });
  }

  async removeMember(groupId: number, userId: number) {
    return await prisma.membersOfGroup.deleteMany({
      where: {
        groupId,
        userId,
      },
    });
  }

  async getMemberDetails(groupId: number, userId: number) {
    return prisma.membersOfGroup.findMany({
      where: {
        groupId,
        userId,
        
      },

      include: {
        user: {
          select: {
            id: true,
            name: true,
            image: {
              select: {
                filePath: true,
              },
            },
          },
        },
      },
    });
  }
  async getMembers(groupId: number, limit: number, cursor?: number) {
    return prisma.membersOfGroup.findMany({
      where: {
        groupId,
        leavedAt: null,
      },
      orderBy: [{ joinedAt: "desc" }, { id: "desc" }],
      take: limit,
      ...(cursor !== undefined
        ? {
            skip: 1,
            cursor: {
              id: cursor,
            },
          }
        : {}),
      include: {
        user: {
          select: {
            id: true,
            name: true,
            image: {
              select: {
                filePath: true,
              },
            },
          },
        },
      },
    });
  }
  //  group: {
  //           select: {
  //             posts: {
  //               select: {
  //                 id: true,
  //                 status: true,
  //                 createdAt: true,
  //                 content: true,
  //                 updatedAt: true,
  //                 images: {
  //                   select: {
  //                     image: {
  //                       select: {
  //                         filePath: true,
  //                       },
  //                     },
  //                   },
  //                 },
  //                 parentPost: {
  //                   select: {
  //                     id: true,
  //                     content: true,
  //                     images: {
  //                       select: {
  //                         image: {
  //                           select: {
  //                             filePath: true,
  //                           },
  //                         },
  //                       },
  //                     },
  //                     author: {
  //                       select: {
  //                         id: true,
  //                         name: true,
  //                         image: {
  //                           select: {
  //                             filePath: true,
  //                           },
  //                         },
  //                       },
  //                     },
  //                   },
  //                 },
  //               },
  //             },
  //           },
  //         },
  async updateMemberRole(groupId: number, userId: number, role: GroupRole) {
    return await prisma.membersOfGroup.updateMany({
      where: {
        groupId,
        userId,
      },
      data: {
        role,
      },
    });
  }

  async getGroupModeratorIds(groupId: number): Promise<number[]> {
    const members = await prisma.membersOfGroup.findMany({
      where: {
        groupId,
        leavedAt: null,
        role: { in: [GroupRole.owner, GroupRole.admin] },
      },
      select: {
        userId: true,
      },
    });

    return members.map((member) => member.userId);
  }

  async cancelPendingJoinRequest(groupId: number, userId: number) {
    return await prisma.groupJoinRequest.deleteMany({
      where: {
        groupId,
        userId,
        status: GroupStatusRequest.pending,
      },
    });
  }

  async updateGroup(data: {
    groupId: number;
    name?: string;
    description?: string | null;
    rules?: string | null;
    isOpen?: boolean;
    isPrivate?: boolean;
    canAnyOneWritePost?: boolean;
    newCover?: { publicId: string; fileName: string; filePath: string };
    removeCover?: boolean;
  }) {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.group.findUnique({
        where: { id: data.groupId },
        select: {
          id: true,
          coverId: true,
          cover: { select: { id: true, filePath: true } },
        },
      });
      if (!existing) {
        return null;
      }

      const updateData: Prisma.GroupUpdateInput = {};
      if (data.name !== undefined) updateData.name = data.name;
      if (data.description !== undefined)
        updateData.description = data.description;
      if (data.rules !== undefined) updateData.rules = data.rules;
      if (data.isOpen !== undefined) updateData.isOpen = data.isOpen;
      if (data.isPrivate !== undefined) updateData.isPrivate = data.isPrivate;
      if (data.canAnyOneWritePost !== undefined)
        updateData.canAnyOneWritePost = data.canAnyOneWritePost;

      let oldCoverId: number | null = null;
      let deletedImagePath: string | null = null;

      if (data.newCover) {
        const createdCover = await tx.image.create({
          data: {
            publicId: data.newCover.publicId,
            fileName: data.newCover.fileName,
            filePath: data.newCover.filePath,
          },
        });
        updateData.cover = { connect: { id: createdCover.id } };
        if (existing.coverId !== null) {
          oldCoverId = existing.coverId;
          deletedImagePath = existing.cover?.filePath ?? null;
        }
      } else if (data.removeCover && existing.coverId !== null) {
        updateData.cover = { disconnect: true };
        oldCoverId = existing.coverId;
        deletedImagePath = existing.cover?.filePath ?? null;
      }

      const updatedGroup = await tx.group.update({
        where: { id: data.groupId },
        data: updateData,
        include: {
          cover: {
            select: {
              id: true,
              publicId: true,
              fileName: true,
              filePath: true,
            },
          },
        },
      });

      if (oldCoverId !== null) {
        await tx.image.deleteMany({
          where: { id: oldCoverId },
        });
      }

      return { group: updatedGroup, deletedImagePath };
    });
  }

  async transferOwnership(
    groupId: number,
    currentOwnerId: number,
    targetUserId: number,
  ): Promise<"transferred" | "owner_changed" | "target_missing"> {
    try {
      return await prisma.$transaction(async (tx) => {
        const demoted = await tx.membersOfGroup.updateMany({
          where: {
            groupId,
            userId: currentOwnerId,
            leavedAt: null,
            role: GroupRole.owner,
          },
          data: { role: GroupRole.admin },
        });

        if (demoted.count === 0) {
          return "owner_changed";
        }

        const promoted = await tx.membersOfGroup.updateMany({
          where: {
            groupId,
            userId: targetUserId,
            leavedAt: null,
          },
          data: { role: GroupRole.owner },
        });

        if (promoted.count === 0) {
          throw new OwnershipTransferTargetMissingError();
        }

        return "transferred";
      });
    } catch (error) {
      if (error instanceof OwnershipTransferTargetMissingError) {
        return "target_missing";
      }
      throw error;
    }
  }

  async kickMember(groupId: number, targetUserId: number) {
    return await prisma.membersOfGroup.updateMany({
      where: {
        groupId,
        userId: targetUserId,
        leavedAt: null,
      },
      data: {
        leavedAt: new Date(),
      },
    });
  }

  async getMyGroups(userId: number, limit: number, cursor?: number) {
    return await prisma.membersOfGroup.findMany({
      where: {
        userId,
        leavedAt: null,
      },
      orderBy: [{ id: "desc" }],
      take: limit + 1,
      ...(cursor !== undefined
        ? {
            cursor: { id: cursor },
            skip: 1,
          }
        : {}),
      select: {
        id: true,
        role: true,
        joinedAt: true,
        group: {
          select: {
            id: true,
            name: true,
            description: true,
            isOpen: true,
            isPrivate: true,
            canAnyOneWritePost: true,
            createdAt: true,
            cover: { select: { filePath: true } },
            _count: {
              select: {
                members: { where: { leavedAt: null } },
                posts: {
                  where: { status: postStatus.approved, deletedAt: null },
                },
              },
            },
          },
        },
      },
    });
  }

  async searchGroups(query: string, limit: number, cursor?: number) {
    return await prisma.group.findMany({
      where: {
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { description: { contains: query, mode: "insensitive" } },
        ],
      },
      orderBy: [{ id: "desc" }],
      take: limit + 1,
      ...(cursor !== undefined
        ? {
            cursor: { id: cursor },
            skip: 1,
          }
        : {}),
      select: {
        id: true,
        name: true,
        description: true,
        isOpen: true,
        isPrivate: true,
        canAnyOneWritePost: true,
        createdAt: true,
        cover: { select: { filePath: true } },
        _count: {
          select: {
            members: { where: { leavedAt: null } },
          },
        },
      },
    });
  }

  async getUserGroupStatuses(userId: number, groupIds: number[]) {
    if (groupIds.length === 0) {
      return {
        memberships: new Map<number, string>(),
        requests: new Map<number, string>(),
      };
    }

    const [memberRows, requestRows] = await Promise.all([
      prisma.membersOfGroup.findMany({
        where: {
          userId,
          groupId: { in: groupIds },
          leavedAt: null,
        },
        select: { groupId: true, role: true },
      }),
      prisma.groupJoinRequest.findMany({
        where: {
          userId,
          groupId: { in: groupIds },
        },
        select: { groupId: true, status: true },
      }),
    ]);

    const memberships = new Map<number, string>();
    for (const row of memberRows) {
      memberships.set(row.groupId, row.role);
    }

    const requests = new Map<number, string>();
    for (const row of requestRows) {
      requests.set(row.groupId, row.status);
    }

    return { memberships, requests };
  }
}
export default GroupRepository;
