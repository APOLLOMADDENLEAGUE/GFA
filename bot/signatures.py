"""Fixed Sevens editions. The match and card inspector share this playbook."""
def power(name, role, goal, description, fx, color, **rules):
    return dict(name=name,role=role,goal=goal,description=description,fx=fx,color=color,**rules)


# Range and reach are yards, velocity is extra yards/sec, and phase and burst
# are seconds after the catch. Drag is the fraction of normal pursuit speed.
POWERS={
    'legend:eclipse':power('Twin Eclipse','QB',4,
        'Two blazing echoes split from the pass. Gain 16 yards of range and slow coverage in flight.',
        'eclipse','#ffcc32',range=16,velocity=6,drag=.74),
    'legend:reaper':power('Soul Slip','WR',2,
        'Fade through tackles for 0.7 seconds after the catch and leave a ghost trail.',
        'wraith','#ae87ff',phase=.70,reach=.65),
    'legend:bullfrog':power('Bullfrog Bounce','WR',2,
        'Leap for a pass up to 2 extra yards away, then spring forward with a speed burst.',
        'leap','#90ff4f',reach=2,burst=.65,speed=1.42),
    'legend:shaq':power('Riptide','QB',3,
        'Send a wave downfield. Defenders near the landing point slow sharply while the ball flies.',
        'wave','#43efff',drag=.48,zone=9,range=6),
    'legend:mvp':power('Midas Touch','QB',3,
        'A golden pass gives any target extra reach and a stronger catch in traffic.',
        'gild','#ffdb39',reach=1.25,grip=.14),
    'legend:gunslinger':power('Quick Draw','QB',3,
        'Fire a tracer with 10 extra yards of range and a much faster spiral.',
        'bolt','#fff2ad',range=10,velocity=16),
    'legend:mai':power('Royal Flush','WR',3,
        'Three crowns grant extra reach, a stronger contested catch and a burst after the catch.',
        'crowns','#ffce28',reach=1.3,grip=.15,burst=.65,speed=1.32),
    'legend:dootmean':power('Deep Freeze','WR',2,
        'Chill defenders within 7 yards of the target in flight and for a second after the catch.',
        'frost','#a0faff',zone=7,drag=.55,chill=1),
    'legend:sparks':power('Tidal Rush','WR',2,
        'Break into a two-color sprint for 1.25 seconds after the catch.',
        'stream','#4afaff',speed=1.5,burst=1.25),
    'event:jipper':power('Cape Flight','QB',3,
        'Launch a deep pass with 20 extra yards of range and extra reach at the catch point.',
        'cape','#ff4857',range=20,reach=.7),
    'event:jbx':power('Jackfire','QB',3,
        'Throw a blazing pumpkin pass that travels faster and ignites a sprint after the catch.',
        'ember','#ff8928',velocity=9,burst=.8,speed=1.36),
    'event:quan':power('Overclock','QB',2,
        'A gear-driven pass speeds up both the spiral and the receiver racing to the ball.',
        'gear','#ffe82e',velocity=7,track=1.42),
    'event:icczz':power('Gravy Train','QB',3,
        'The receiver gets a brief tackle shield and a speed boost on a completed pass.',
        'feast','#ffb547',phase=.42,burst=1,speed=1.28),
    'event:kenny':power('Wing Escape','WR',1,
        'Fan out the feathers for a quick escape and a short tackle shield after the catch.',
        'feather','#ff7626',phase=.36,burst=.54,speed=1.45),
    'event:death':power('Second Helping','WR',1,
        'Pull in a wide throw with 1.55 extra yards of reach.',
        'orbit','#ffac41',reach=1.55),
    'event:eden-tb':power('Harvest Moon','WR',2,
        'A harvest halo helps secure a contested catch and shields the first step.',
        'moon','#ffdb83',grip=.17,phase=.32),
    'event:dongfrog':power('Bog Fog','WR',1,
        'A cloud of mist slows defenders close to the target during the throw.',
        'mist','#88f5a2',drag=.63,zone=6),
    'event:eden-hh':power('Bat Swarm','WR',2,
        'Bats screen the catch and help you close quickly on the ball.',
        'bats','#c7a2ff',track=1.38,grip=.12),
    'event:flows':power('Ghost Route','WR',1,
        'Glide to the target faster and reach an extra yard for the pass.',
        'ghost','#e5f6ff',track=1.3,reach=1),
    'event:sushi':power('Shadow Slice','OL',1,
        'Cut the block by 0.65 seconds and get a quicker first step.',
        'slice','#e395ff',shed=.65,chase=1.16),
    'event:deion':power('Haunted Hands','OL',1,
        'Extend tackle range by 1.25 yards and win the timing window for a swim or spin.',
        'claw','#ff6669',radius=1.25,rip=True),
    'event:vishy':power('Hex Breaker','OL',1,
        'Shatter the block 0.85 seconds early with a violet shockwave.',
        'shock','#aa84ff',shed=.85),
    'event:velcarus':power('Wild Turkey','OL',1,
        'Chase the ball carrier with 40% more speed and a longer tackle reach.',
        'rush','#ff9042',chase=1.4,radius=.45),
    'event:rj':power('Carving Time','OL',1,
        'Shed 0.35 seconds faster and turn a swim or spin into a guaranteed win.',
        'slash','#ffcf5c',shed=.35,rip=True),
    'event:stach':power('Corn Maze','OL',1,
        'A vortex slows the runner inside 6 yards of this defender.',
        'vortex','#fff37d',snare=.6)
}
# Keep the print and colour of retired tournament effects for the gallery.
PRINTS={k:{f:p[f] for f in ('role','fx','color')} for k,p in POWERS.items()}
for tag in ('kenny','death','eden-tb','eden-hh','flows','sushi','deion','vishy','velcarus','rj','stach'):
    del POWERS['event:'+tag]
POWERS.update({
    'legend:scrim':power('Cat Eyes','QB',3,
        'After 3 completions, thread one laser pass through pressure and wind with extra catch reach.',
        'cat','#ffc05a',focus=True,reach=1.25,velocity=12),
    'legend:doom':power('Rune Prison','WR',2,
        'Earn 2 catches, tackles or picks combined. Choose one opponent in the huddle to chain until the whistle, on either side.',
        'chains','#56ff9f',chains=True),
    'legend:bench':power('Six Strong','WR',1,
        'After one catch, sit out the next offensive drive. The other six get +18 to skills, speed and football attributes for that drive.',
        'spirit','#ff8aca',bench=True),
    'legend:yac':power('Ankle Eclipse','WR',2,
        'After 2 receptions, your next catch starts a 3-second untackleable juke streak with a 28% speed burst.',
        'cut','#ffd552',phase=3,burst=3,speed=1.28),
    'legend:spot':power('Event Horizon','WR',3,
        'Step through a black hole to the landing point. Even in traffic the portal secures 97% of passes.',
        'portal','#ff65ed',portal=True,phase=.42),
    'legend:glitch':power('Packet Loss','WR',2,
        'Skip past coverage at double tracking speed with a glitch burst after the catch.',
        'glitch','#32ffcb',track=2,burst=1.45,speed=1.7),
    'legend:chazz':power('Flash Step','WR',2,
        'Your next dash travels twice as far. Lightning follows you through the cut.',
        'flash','#ffce54',flash=True),
    'legend:world':power('Global Lobby','WR',2,
        'Pull in passes from three yards farther out and slow defenders across your orbit.',
        'planet','#37e7ff',reach=3,zone=8,drag=.56,chill=1),
    'legend:sandal':power('Sole Crusher','OL',2,
        'Smash the block in under a second, win the move and chase with extra tackle range.',
        'stomp','#ff9653',shed=3,rip=True,chase=1.46,radius=1.3),
    'legend:viking':power('Berserker','OL',1,
        'Charge straight through a block and overwhelm the runner with a longer tackle.',
        'axe','#abe7ff',shed=1.4,rip=True,radius=1,chase=1.18),
    'legend:creator':power('Admin Override','WR',5,
        'Rewrite the next target. Warp to the pass, guarantee the catch and phase through tackles for 2 seconds at double pace.',
        'admin','#79faff',portal=True,phase=2,burst=2,speed=2),
    'legend:confidence':power('Limit Break','WR',2,
        'Transform for the next two offensive snaps. Every game attribute gets a temporary boost.',
        'green','#92ff52',transform=True),
    'legend:live':power('Live Feed','OL',1,
        'Beat the block early and slow the runner inside six yards of the broadcast booth.',
        'mic','#ff526b',shed=.95,snare=.6),
    'legend:banned':power('Lockout','DEF',2,
        'Cage the nearest opponent at the next defensive snap for 1.25 seconds.',
        'bars','#ffa822',cage=True),
})
BY_NAME={p['name']:p for p in POWERS.values()}
UNIQUE=('legend:eclipse','legend:spot','legend:creator')


def assignment(slot):
    return 'QB' if slot==0 else 'WR' if slot<4 else 'OL'


def signature(card,slot):
    p=POWERS.get(card.get('id'))
    if not p:return None
    role=assignment(slot)
    if role==p['role'] or p.get('cage') or p.get('chains') or (slot and p.get('bench')):return p
    # Extra quarterbacks and other off-position cards retain the edition's
    # visible power, using a trigger and bonus usable in the assigned slot.
    alternate={'QB':dict(goal=3,range=8,velocity=5),
               'WR':dict(goal=2,reach=1,burst=.6,speed=1.3),
               'OL':dict(goal=1,shed=.45,chase=1.18)}
    return dict(name=p['name'],role=role,**alternate[role])
