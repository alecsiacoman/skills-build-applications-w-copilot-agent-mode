import { Activity, Team, User, Workout } from '../models/index.js';

type ActivityInput = {
  userId?: unknown;
  teamId?: unknown;
  type?: unknown;
  minutes?: unknown;
  points?: unknown;
  occurredAt?: unknown;
};

function badRequest(message: string) {
  return Object.assign(new Error(message), { status: 400 });
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw badRequest('Activity must be an object');
  }

  const { userId, teamId, type, minutes, points, occurredAt } = input as ActivityInput;
  if (typeof userId !== 'string' || typeof teamId !== 'string' || typeof type !== 'string' || !type.trim()) {
    throw badRequest('userId, teamId, and type are required');
  }
  if (!/^[\da-f]{24}$/i.test(userId) || !/^[\da-f]{24}$/i.test(teamId)) {
    throw badRequest('userId and teamId must be valid IDs');
  }
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    throw badRequest('minutes must be a positive number');
  }
  if (points !== undefined && (typeof points !== 'number' || !Number.isFinite(points) || points <= 0)) {
    throw badRequest('points must be a positive number');
  }

  const activityDate = occurredAt === undefined ? new Date() : new Date(occurredAt as string | number | Date);
  if (Number.isNaN(activityDate.getTime())) {
    throw badRequest('occurredAt must be a valid date');
  }
  const [user, team] = await Promise.all([User.exists({ _id: userId }), Team.exists({ _id: teamId })]);
  if (!user || !team) {
    throw badRequest('userId and teamId must reference existing records');
  }

  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: points ?? minutes,
    occurredAt: activityDate,
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw badRequest('Team must be an object');
  }
  const { name, mascot, members } = input as { name?: unknown; mascot?: unknown; members?: unknown };
  if (typeof name !== 'string' || !name.trim() || typeof mascot !== 'string' || !mascot.trim()) {
    throw badRequest('name and mascot are required');
  }
  if (members !== undefined && (!Array.isArray(members) || members.some((member) => typeof member !== 'string' || !/^[\da-f]{24}$/i.test(member)))) {
    throw badRequest('members must be an array of valid user IDs');
  }
  const memberIds = (members ?? []) as string[];
  const existingMembers = await User.countDocuments({ _id: { $in: memberIds } });
  if (existingMembers !== memberIds.length) {
    throw badRequest('members must reference existing users');
  }
  return Team.create({ name: name.trim(), mascot: mascot.trim(), members: memberIds });
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate<{ teamName: string; totalPoints: number }>([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
    {
      $lookup: {
        from: Team.collection.name,
        localField: '_id',
        foreignField: '_id',
        as: 'team',
      },
    },
    { $unwind: '$team' },
    { $sort: { totalPoints: -1, 'team.name': 1 } },
    { $project: { _id: 0, teamName: '$team.name', totalPoints: 1 } },
  ]);
  return totals.map((team, index) => ({ ...team, rank: index + 1 }));
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail }).lean();
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const activity = await Activity.findOne({ user: user._id }).sort({ occurredAt: -1 }).lean();
  const focusByActivity: Record<string, string> = {
    walk: 'endurance',
    run: 'endurance',
    cycle: 'endurance',
    strength: 'strength',
  };
  const preferredFocuses = [
    user.fitnessGoal.toLowerCase(),
    ...(activity ? [focusByActivity[activity.type.toLowerCase()] ?? activity.type.toLowerCase()] : []),
  ];
  const workouts = await Workout.find().lean();
  const rankedWorkouts = workouts
    .map((workout, index) => ({ workout, index, preference: preferredFocuses.indexOf(workout.focus.toLowerCase()) }))
    .sort((left, right) => {
      const leftPreference = left.preference < 0 ? Number.MAX_SAFE_INTEGER : left.preference;
      const rightPreference = right.preference < 0 ? Number.MAX_SAFE_INTEGER : right.preference;
      return leftPreference - rightPreference || left.index - right.index;
    });

  return rankedWorkouts.map(({ workout }) => ({
    ...workout,
    reason: activity
      ? `Recommended based on your ${activity.type} activity and ${workout.focus} focus.`
      : `Recommended based on your ${user.fitnessGoal} fitness goal.`,
  }));
}

export { User };
