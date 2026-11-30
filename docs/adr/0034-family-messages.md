# ADR-0034: Family messages (licensing phase 11)

Status: Accepted
Date: 2026-12-01
Deciders: Engineering, product owner

## Context

Parents can see their child's attendance, tests, fees and meetings (ADR-0030), but they have no way
to ask about them. Questions go to the mentor's personal phone or WhatsApp. The centre loses track,
the mentor is reachable at all hours, and nothing is on record when a mentor leaves or covers
another batch.

## Decisions

### 1. A conversation is about one child

- A parent writes from the child's page (**Messages** tab), with a subject.
- `family_threads` holds the child, the parent, the child's centre, the status (open or closed), and
  who wrote last and when.
- Messages are in `family_messages`. When each person last read a conversation is in
  `family_thread_reads`.
- Threads are limited by centre in the tenancy layer; messages and reads by their thread.

### 2. Who answers

**The centre side** of a conversation is worked out each time, not stored:

- the mentors of the child's active batches (cover mentors while their cover lasts);
- the coordinators at the child's centre.

New mentors therefore see the history, and mentors who leave stop seeing it.

| Who               | Sees                                                   |
| ----------------- | ------------------------------------------------------ |
| Parent            | their own conversations about their own children       |
| Mentor            | conversations about students in the batches they teach |
| Coordinator       | every conversation at their centre                     |
| Head-office admin | every conversation                                     |

- Replying needs the new permission `family:reply`, given to mentors and coordinators; admins have
  every permission.
- Both sides need the `parents` licence module.

### 3. New and unread

- A conversation is **new** for a parent when the centre wrote last and the parent hasn't read it
  since. For staff, it is new when the parent wrote last. One mentor reading a conversation doesn't
  hide it from the coordinator: each person has their own read marker.
- Staff close a conversation when it's done, and a parent writing again reopens it.
- A parent may start at most 10 conversations a day.

### 4. Notifications

- **A parent writes:** every person on the centre side is notified (`family.message`), in the app
  and by email.
- **Staff reply:** the parent is notified (`family.reply`). The notification carries the child, so
  it can also go by SMS or WhatsApp. The new text topic is "Replies to their messages"
  (ADR-0032).

## Consequences

- Mentors no longer need to give parents their own numbers.
- Not done:
  - attachments;
  - staff starting a conversation with a parent (notices and PTM notes cover that);
  - office hours or auto-replies;
  - message search.
