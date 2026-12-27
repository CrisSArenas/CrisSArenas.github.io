import type { EngProject } from '../types.ts';

export const text: EngProject = {
  slug: 'warehouse-fleet', url: '/lab/warehouse-fleet/', group: 'Robotics', title: 'Warehouse fleet',
  line: 'Robots bring shelves to the people who pack. Click a robot to break it down, and watch the others find a way around it.',
  summary: 'A simulated warehouse in which up to 51 robots share one floor: every route is planned in space and time, broken robots are driven around, and closed aisles stay empty.',
  result: { value: 'No collision', label: 'Through breakdowns, closed aisles and lost connections' },
  tags: ['Multi-agent path finding', 'Motion planning', 'Simulation', 'TypeScript'], back: { href: '/lab/', label: 'Robotics and edge AI' }, poster: '/assets/images/machines/warehouse.webp', lesson: { href: '/assets/visuals/warehouse-fleet.html', label: 'See why they never crash', title: 'Why the robots never crash', line: 'Look up: the future of every robot stands above the floor.' },
  plain: 'Each robot drives under a shelf, lifts it, carries it to a person, waits until the goods are taken, and puts the shelf back. A planner gives every robot a route that no other robot will cross at the same moment.',
  facts: [['Role', 'Independent project'], ['Built with', 'TypeScript, Three.js'], ['Planner', 'Prioritized planning with safe intervals (SIPP)'], ['Floor', '51 robots, 186 shelves, 5 stations'], ['Status', 'Simulation, no hardware']],
  why: [
    'One robot that finds its way is easy. Fifty robots in aisles that are one robot wide can block each other forever, and one breakdown is enough to start it.',
    'So the planner books floor, not only paths. Every cell of the floor has one owner at a time, and a robot owns a cell before it passes the last point at which it could still stop. At any moment, all robots can brake without touching each other.',
    'Nothing can lock up in normal operation, because a route is only accepted if it ends in a place where the robot is in nobody’s way: under a shelf, at a station or at its charger. If nobody received a new route, everybody would still arrive, and the floor would be clear again.'
  ],
  steps: [
    { title: 'Choose', text: 'A free robot takes the order that costs the least time. Orders close to their deadline count more. The same goods stand on several shelves, so there is always a choice.' },
    { title: 'Plan', text: 'A search through space and time (A* over safe intervals) finds the quickest route between all existing bookings, with the real acceleration, braking and turning times of the robot.' },
    { title: 'Book', text: 'The route is written into a table: which cell, from when, until when. Two robots can never book the same cell at the same time, and so they cannot swap places either.' },
    { title: 'Drive', text: 'The robot drives exactly what was planned. The teal squares on the floor are the cells it owns at this moment: where it is, and what it needs to stop.' },
    { title: 'Repair', text: 'When something breaks or an aisle closes, only the bookings that are no longer valid are removed. Those robots get a new route from the speed they have, without stopping first.' }
  ],
  safeguards: [
    { risk: 'A robot breaks down', prevents: 'It brakes on floor that it already owns and becomes an obstacle. Routes through it are planned again, and its order goes to another robot with another shelf.', tested: 'Random breakdowns in fleets of 10 to 51 robots. Every order was still delivered.' },
    { risk: 'A person walks into an aisle', prevents: 'The aisle is closed first. Robots inside drive out, none may enter, and the person walks in only when the aisle is empty. The crossing in front of it is held free in the same way.', tested: 'A separate check looks at the position of every robot ten times for every second, without knowing the plans.' },
    { risk: 'A robot loses contact', prevents: 'It may only drive on cells it owns, and those include its braking distance. Without contact it stops there by itself, and the others drive around it.', tested: 'All robots lose contact in the same instant, again and again. None touches another.' },
    { risk: 'Two robots want the same space', prevents: 'The booking table accepts one owner for each cell and moment. Whoever plans second waits or takes another way.', tested: 'A test compares all bookings of all robots with each other after every tenth of a second.' },
    { risk: 'No way is left', prevents: 'If broken robots block every way out, a robot stands still on its own cells and tries again until there is one. It never forces its way.', tested: 'Runs with several broken robots at once, which go on without help when the robots are repaired.' }
  ],
  limits: [
    'This is a simulation. There is no real robot behind it, and real ones slip, drift and see badly.',
    'Every robot drives exactly as planned. In a real warehouse, small delays would have to be passed on to the robots that come after.',
    'The routes are good, not perfect: robots plan one after another, and earlier routes are not improved for the benefit of later ones.',
    'After a breakdown, freedom from lock-ups is tested, not proven. If broken robots close off a corner, the robots inside wait for the repair.',
    'The best number of robots is true for this floor, with these five stations and these orders. Another building has another number.',
    'A closed aisle is a rule in software. Where people work, certified sensors that stop the robot are needed as well.'
  ]
};
