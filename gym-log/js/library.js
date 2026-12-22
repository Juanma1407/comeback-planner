/* Exercise library. One line each: name|primary|secondary|equipment|movement|cue|type */
(function(){
const PATTERNS={
press:["Bouncing the weight off your chest","Flaring elbows straight out","Losing your upper-back squeeze"],
incline:["Bench set too steep, so shoulders take over","Half reps at the bottom","Wrists bent back"],
fly:["Turning it into a press","Going deeper than your shoulders like","Using momentum"],
pushup:["Hips sagging","Elbows flared wide","Short range of motion"],
dip:["Dropping too deep too fast","Shrugging shoulders to ears","Swinging the legs"],
vpull:["Pulling with arms only","Leaning far back and swinging","Stopping short of a full stretch"],
row:["Jerking with the lower back","Shrugging instead of pulling elbows back","No pause at the top"],
pullover:["Bending the elbows too much","Arching the lower back","Rushing the stretch"],
hinge:["Rounding the lower back","Bar drifting away from your legs","Turning it into a squat"],
backext:["Over-arching at the top","Swinging for momentum","Rounding under load"],
ohp:["Leaning back into an incline press","Half reps","Pressing the bar in front instead of over your head"],
lateral:["Swinging the weight up","Shrugging with your traps","Going too heavy"],
rear:["Using your back to heave","Bending and straightening the elbows","Weight too heavy to control"],
frontraise:["Swinging from the hips","Raising far above shoulder height","Rushing the way down"],
upright:["Pulling too high and pinching shoulders","Grip too narrow","Jerking the weight"],
shrug:["Rolling the shoulders","Bending the elbows","Tiny rushed reps"],
curl:["Swinging your hips","Elbows drifting forward","Dropping the weight on the way down"],
pushdown:["Elbows moving off your sides","Leaning your bodyweight on it","Not locking out"],
extension:["Elbows flaring wide","Cutting the stretch short","Weight too heavy for your elbows"],
closegrip:["Grip so narrow the wrists hurt","Elbows flaring out","Bouncing off the chest"],
wrist:["Moving the whole arm","Using too much weight","Rushing the reps"],
carry:["Leaning to one side","Short shuffling panic steps","Letting shoulders roll forward"],
squat:["Knees caving inward","Heels lifting off the floor","Cutting depth as weight goes up"],
legpress:["Lower back peeling off the pad","Locking knees hard","Quarter reps"],
lunge:["Front knee caving in","Pushing off the back foot","Short wobbly steps"],
legext:["Kicking the weight up","Hips lifting off the seat","No control on the way down"],
legcurl:["Hips popping up","Short range","Letting the weight crash down"],
thrust:["Over-arching the lower back","Feet too far or too close","No squeeze at the top"],
abduct:["Using momentum","Rocking the torso","Rushing the return"],
calf:["Bouncing at the bottom","No pause at the top","Half range"],
crunch:["Yanking on your neck","Pulling with hip flexors only","Holding your breath"],
legraise:["Swinging","Lower back arching off control","Dropping the legs"],
rotate:["Twisting only the arms","Rushing with no control","Rounding the back"],
plank:["Hips too high or sagging","Holding your breath","Looking up and cranking the neck"],
neck:["Using heavy weight","Fast jerky reps","Forcing end range"],
cardio:["Starting far too fast","Slumping your posture","Skipping the warm-up"],
power:["Pulling early with the arms","Losing a flat back","Chasing reps when form breaks"],
condition:["Sacrificing form for speed","Skipping rest between rounds","No warm-up"],
thai:["Dropping your guard","Forgetting to breathe out on strikes","Feet getting square or crossed"]
};
const DATA=`
Barbell Bench Press|chest|triceps,shoulders|barbell|press|Feet planted, shoulder blades back, touch mid-chest, press up and slightly back
Incline Barbell Bench Press|chest|shoulders,triceps|barbell|incline|Bench 30 degrees, bar to upper chest
Decline Barbell Bench Press|chest|triceps|barbell|press|Secure legs, bar to lower chest
Paused Bench Press|chest|triceps,shoulders|barbell|press|Stop one second on the chest, stay tight
Dumbbell Bench Press|chest|triceps,shoulders|dumbbell|press|Lower to chest level, press up and slightly in
Incline Dumbbell Press|chest|shoulders,triceps|dumbbell|incline|30 degree bench, deep controlled stretch
Decline Dumbbell Press|chest|triceps|dumbbell|press|Elbows about 45 degrees from your sides
Neutral Grip Dumbbell Press|chest|triceps,shoulders|dumbbell|press|Palms facing each other, easy on shoulders
Dumbbell Floor Press|chest|triceps|dumbbell|press|Upper arms touch the floor softly, then press
Barbell Floor Press|chest|triceps|barbell|press|Pause elbows on the floor, drive up
Smith Machine Bench Press|chest|triceps,shoulders|smith|press|Line the bar up with mid-chest
Smith Machine Incline Press|chest|shoulders,triceps|smith|incline|Low incline, bar to upper chest
Machine Chest Press|chest|triceps,shoulders|machine|press|Handles at mid-chest height, do not slam the stack
Incline Machine Press|chest|shoulders,triceps|machine|incline|Back flat on the pad, press up and in
Hammer Strength Chest Press|chest|triceps|machine|press|Drive evenly, squeeze at the top
Dumbbell Fly|chest|shoulders|dumbbell|fly|Soft elbows, open wide, hug back up
Incline Dumbbell Fly|chest|shoulders|dumbbell|fly|Stretch across upper chest, same elbow bend throughout
Cable Fly|chest|shoulders|cable|fly|Step forward, bring hands together at chest height
Low to High Cable Fly|chest|shoulders|cable|fly|Scoop up to eye level for upper chest
High to Low Cable Fly|chest||cable|fly|Sweep down to your hips for lower chest
Pec Deck|chest|shoulders|machine|fly|Elbows soft, squeeze one second
Band Chest Press|chest|triceps|band|press|Anchor behind you, press to full extension
Band Fly|chest||band|fly|Wide arc, meet in front
Push-Up|chest|triceps,shoulders,abs|bodyweight|pushup|Straight line head to heels, chest to floor|bw
Incline Push-Up|chest|triceps|bodyweight|pushup|Hands on a bench, easier version|bw
Decline Push-Up|chest|shoulders,triceps|bodyweight|pushup|Feet on a bench, hits upper chest|bw
Diamond Push-Up|triceps|chest|bodyweight|pushup|Hands together under chest|bw
Plyo Push-Up|chest|triceps|bodyweight|pushup|Explode off the floor, land soft|bw
Chest Dip|chest|triceps,shoulders|bodyweight|dip|Lean forward, lower until elbows about 90 degrees|bw
Assisted Dip|chest|triceps|machine|dip|The number is the assistance, lower is harder|assist
Landmine Press|chest|shoulders,triceps|barbell|incline|Press the bar end up and forward
Svend Press|chest||other|press|Squeeze plates together and press out
Deadlift|back|glutes,hamstrings,lowerback,traps|barbell|hinge|Bar over mid-foot, brace, push the floor away
Sumo Deadlift|glutes|hamstrings,quads,back|barbell|hinge|Wide stance, knees out, chest up
Trap Bar Deadlift|glutes|quads,back,hamstrings|other|hinge|Stand inside the bar, drive through mid-foot
Rack Pull|back|traps,lowerback,glutes|barbell|hinge|Start bar around the knees, lock out hard
Pull-Up|back|biceps,forearms|bodyweight|vpull|Dead hang to chin over bar, drive elbows down|bw
Chin-Up|back|biceps|bodyweight|vpull|Palms toward you, chest to the bar|bw
Neutral Grip Pull-Up|back|biceps|bodyweight|vpull|Palms facing, full stretch at the bottom|bw
Weighted Pull-Up|back|biceps|other|vpull|Belt or dumbbell between feet, log added weight|bw
Assisted Pull-Up|back|biceps|machine|vpull|The number is the assistance, lower is harder|assist
Band Assisted Pull-Up|back|biceps|band|vpull|Knee in the band, full range|bw
Lat Pulldown|back|biceps|cable|vpull|Bar to upper chest, elbows toward back pockets
Close Grip Lat Pulldown|back|biceps|cable|vpull|V-handle to chest, stay tall
Wide Grip Lat Pulldown|back|biceps|cable|vpull|Slight lean, pull to collarbone
Reverse Grip Lat Pulldown|back|biceps|cable|vpull|Underhand grip, elbows close
Single Arm Lat Pulldown|back|biceps|cable|vpull|Pull elbow to hip, feel the lat
Machine Lat Pulldown|back|biceps|machine|vpull|Chest on pad, full stretch overhead
Straight Arm Pulldown|back|abs|cable|pullover|Arms long, sweep bar to thighs
Machine Pullover|back|chest|machine|pullover|Drive with elbows, slow on the return
Dumbbell Pullover|back|chest|dumbbell|pullover|Across a bench, stretch overhead then pull over
Barbell Row|back|biceps,lowerback,traps|barbell|row|Hinge to about 45 degrees, pull to lower ribs
Pendlay Row|back|biceps,lowerback|barbell|row|Torso flat, each rep starts from the floor
Underhand Barbell Row|back|biceps|barbell|row|Palms up, pull to the belly
T-Bar Row|back|biceps,traps|barbell|row|Chest proud, squeeze shoulder blades
Chest Supported T-Bar Row|back|biceps|machine|row|Chest stays on pad
One Arm Dumbbell Row|back|biceps|dumbbell|row|Hand on bench, pull dumbbell to hip
Chest Supported Dumbbell Row|back|biceps,traps|dumbbell|row|Face down on incline bench
Seated Cable Row|back|biceps,traps|cable|row|Sit tall, pull to stomach, reach forward slowly
Wide Grip Cable Row|back|traps,shoulders|cable|row|Elbows out, pull to upper stomach
Single Arm Cable Row|back|biceps|cable|row|Let the shoulder reach, then pull
Machine Row|back|biceps|machine|row|Chest on pad, elbows past your ribs
Hammer Strength Row|back|biceps|machine|row|Drive each elbow back, pause
Smith Machine Row|back|biceps|smith|row|Hinge and pull to lower ribs
Meadows Row|back|biceps,traps|barbell|row|Landmine row with overhand grip, elbow flared a bit
Seal Row|back|biceps|barbell|row|Lie on raised bench, no leg drive
Inverted Row|back|biceps,abs|bodyweight|row|Body straight, chest to bar|bw
Kettlebell Row|back|biceps|kettlebell|row|Flat back, pull to hip
Band Row|back|biceps|band|row|Anchor in front, squeeze back
Renegade Row|back|abs,biceps|dumbbell|row|Plank on dumbbells, row without twisting
Back Extension|lowerback|glutes,hamstrings|bodyweight|backext|Hinge at hips, finish in a straight line|bw
Weighted Back Extension|lowerback|glutes,hamstrings|other|backext|Hold a plate to chest
Machine Back Extension|lowerback||machine|backext|Slow and smooth, no jerking
Reverse Hyperextension|lowerback|glutes,hamstrings|machine|backext|Swing legs up under control
Good Morning|hamstrings|lowerback,glutes|barbell|hinge|Soft knees, push hips back, chest down
Superman Hold|lowerback|glutes|bodyweight|plank|Lift arms and legs, hold|time
Bird Dog|lowerback|abs,glutes|bodyweight|plank|Opposite arm and leg out, stay level|bw
Overhead Press|shoulders|triceps,traps,abs|barbell|ohp|Squeeze glutes, press up, head through
Seated Barbell Press|shoulders|triceps|barbell|ohp|Back on pad, bar to chin and up
Push Press|shoulders|triceps,quads|barbell|ohp|Small dip, drive with legs, lock out
Seated Dumbbell Shoulder Press|shoulders|triceps|dumbbell|ohp|Start at ear height, press up and slightly in
Standing Dumbbell Press|shoulders|triceps,abs|dumbbell|ohp|Ribs down, no lean back
Arnold Press|shoulders|triceps|dumbbell|ohp|Start palms in, rotate as you press
Machine Shoulder Press|shoulders|triceps|machine|ohp|Seat so handles start at shoulder height
Smith Machine Shoulder Press|shoulders|triceps|smith|ohp|Bar just in front of face
Kettlebell Press|shoulders|triceps,abs|kettlebell|ohp|Wrist straight, forearm vertical
Band Shoulder Press|shoulders|triceps|band|ohp|Stand on band, press overhead
Pike Push-Up|shoulders|triceps|bodyweight|ohp|Hips high, lower head forward of hands|bw
Handstand Push-Up|shoulders|triceps,traps|bodyweight|ohp|Against a wall, controlled depth|bw
Dumbbell Lateral Raise|shoulders||dumbbell|lateral|Lead with elbows to shoulder height
Seated Lateral Raise|shoulders||dumbbell|lateral|No body swing, slow lower
Cable Lateral Raise|shoulders||cable|lateral|Cable behind you, raise out to the side
Machine Lateral Raise|shoulders||machine|lateral|Push with elbows against the pads
Lean Away Lateral Raise|shoulders||dumbbell|lateral|Hold a post and lean, longer range
Band Lateral Raise|shoulders||band|lateral|Stand on band, raise wide
Dumbbell Front Raise|shoulders||dumbbell|frontraise|Raise to eye level
Cable Front Raise|shoulders||cable|frontraise|Smooth arc to shoulder height
Plate Front Raise|shoulders||other|frontraise|Arms long, plate to eye level
Reverse Pec Deck|shoulders|traps,back|machine|rear|Sweep wide, squeeze rear shoulders
Dumbbell Rear Delt Fly|shoulders|traps|dumbbell|rear|Hinged over, raise out wide
Cable Rear Delt Fly|shoulders|traps|cable|rear|Cross cables, pull apart at shoulder height
Face Pull|shoulders|traps,back|cable|rear|Rope to forehead, thumbs back
Band Face Pull|shoulders|traps|band|rear|Pull to face, elbows high
Band Pull-Apart|shoulders|traps,back|band|rear|Arms straight, pull to chest
Rear Delt Row|shoulders|back,traps|dumbbell|rear|Elbows flared wide
Barbell Upright Row|shoulders|traps,biceps|barbell|upright|Wide grip, elbows to shoulder height only
Cable Upright Row|shoulders|traps|cable|upright|Rope or bar, lead with elbows
Cuban Press|shoulders|traps|dumbbell|upright|Light weight, rotate then press
Cable External Rotation|shoulders||cable|rear|Elbow pinned to side, rotate out
Barbell Shrug|traps|forearms|barbell|shrug|Straight up to ears, pause
Dumbbell Shrug|traps|forearms|dumbbell|shrug|Arms by sides, lift and hold
Smith Machine Shrug|traps|forearms|smith|shrug|Stand close, shrug straight up
Cable Shrug|traps||cable|shrug|Low pulley, full stretch at bottom
Machine Shrug|traps||machine|shrug|Pause one second at the top
Trap Bar Shrug|traps|forearms|other|shrug|Heavy and controlled
Prone Y Raise|traps|shoulders|dumbbell|rear|Face down on incline, raise into a Y
Barbell Curl|biceps|forearms|barbell|curl|Elbows at sides, curl without leaning
EZ Bar Curl|biceps|forearms|barbell|curl|Angled grip, full extension
Dumbbell Curl|biceps|forearms|dumbbell|curl|Turn palms up as you lift
Alternating Dumbbell Curl|biceps|forearms|dumbbell|curl|One arm at a time, no swing
Hammer Curl|biceps|forearms|dumbbell|curl|Palms face each other
Cross Body Hammer Curl|biceps|forearms|dumbbell|curl|Curl toward the opposite shoulder
Incline Dumbbell Curl|biceps||dumbbell|curl|Arms hang behind body, big stretch
Preacher Curl|biceps||barbell|curl|Armpits on pad, do not hyperextend
Dumbbell Preacher Curl|biceps||dumbbell|curl|One arm, slow lower
Machine Preacher Curl|biceps||machine|curl|Elbows in line with the pivot
Machine Curl|biceps||machine|curl|Squeeze at the top
Spider Curl|biceps||dumbbell|curl|Chest on incline bench, arms hang
Concentration Curl|biceps||dumbbell|curl|Elbow against inner thigh
Cable Curl|biceps|forearms|cable|curl|Constant tension, elbows still
Rope Hammer Curl|biceps|forearms|cable|curl|Pull the rope ends apart at the top
Bayesian Cable Curl|biceps||cable|curl|Face away, arm behind body
High Cable Curl|biceps||cable|curl|Arms out at shoulder height
Smith Machine Drag Curl|biceps||smith|curl|Drag bar up your torso, elbows back
Zottman Curl|biceps|forearms|dumbbell|curl|Up palms up, down palms down
Reverse Curl|forearms|biceps|barbell|curl|Overhand grip, wrists straight
Kettlebell Curl|biceps|forearms|kettlebell|curl|Hold by the horns
Band Curl|biceps||band|curl|Stand on band, curl smoothly
Cable Pushdown|triceps||cable|pushdown|Elbows pinned, lock out
Rope Pushdown|triceps||cable|pushdown|Split the rope at the bottom
Reverse Grip Pushdown|triceps|forearms|cable|pushdown|Underhand, controlled
Single Arm Pushdown|triceps||cable|pushdown|One side at a time
Band Pushdown|triceps||band|pushdown|Anchor high, full lockout
Skull Crusher|triceps||barbell|extension|Bar to just behind your head
Dumbbell Skull Crusher|triceps||dumbbell|extension|Neutral grip, beside your ears
Overhead Dumbbell Extension|triceps||dumbbell|extension|Both hands on one dumbbell, deep stretch
Overhead Cable Extension|triceps||cable|extension|Face away, extend forward and up
Cross Body Cable Extension|triceps||cable|extension|Arm across body, extend down and out
Machine Triceps Extension|triceps||machine|extension|Elbows on pad
Dumbbell Kickback|triceps||dumbbell|extension|Upper arm parallel to floor
JM Press|triceps|chest|barbell|closegrip|Lower toward the throat line with elbows forward
Close Grip Bench Press|triceps|chest,shoulders|barbell|closegrip|Hands shoulder width, elbows tucked
Smith Close Grip Press|triceps|chest|smith|closegrip|Elbows close to ribs
Triceps Dip|triceps|chest,shoulders|bodyweight|dip|Stay upright, full lockout|bw
Bench Dip|triceps|shoulders|bodyweight|dip|Hips close to bench|bw
Machine Dip|triceps|chest|machine|dip|Press down to lockout
Wrist Curl|forearms||barbell|wrist|Forearms on bench, curl wrists up
Reverse Wrist Curl|forearms||dumbbell|wrist|Palms down, lift knuckles
Behind Back Wrist Curl|forearms||barbell|wrist|Bar behind you, curl fingers
Wrist Roller|forearms||other|wrist|Roll the weight up and down
Plate Pinch Hold|forearms||other|carry|Pinch two plates, hold|time
Dead Hang|forearms|back|bodyweight|carry|Hang from the bar, shoulders active|time
Farmer's Carry|forearms|traps,abs|dumbbell|carry|Walk tall with heavy weights|time
Suitcase Carry|abs|forearms,traps|kettlebell|carry|One side only, do not lean|time
Grip Trainer|forearms||other|wrist|Close fully, open slowly
Back Squat|quads|glutes,hamstrings,lowerback,abs|barbell|squat|Brace, sit down between your hips, drive up
Front Squat|quads|glutes,abs|barbell|squat|Elbows high, stay upright
Paused Squat|quads|glutes|barbell|squat|Hold two seconds at the bottom
Box Squat|glutes|quads,hamstrings|barbell|squat|Sit back to the box, do not relax
Zercher Squat|quads|glutes,abs|barbell|squat|Bar in elbow crease
Goblet Squat|quads|glutes|dumbbell|squat|Hold at chest, elbows inside knees
Kettlebell Goblet Squat|quads|glutes|kettlebell|squat|Chest tall, full depth
Dumbbell Squat|quads|glutes|dumbbell|squat|Dumbbells at sides
Hack Squat|quads|glutes|machine|squat|Back flat, deep controlled reps
Pendulum Squat|quads|glutes|machine|squat|Let knees travel forward
Belt Squat|quads|glutes|machine|squat|Load hangs from hips, easy on back
V-Squat Machine|quads|glutes|machine|squat|Drive through whole foot
Smith Machine Squat|quads|glutes|smith|squat|Feet slightly forward
Bodyweight Squat|quads|glutes|bodyweight|squat|Full depth, arms forward|bw
Jump Squat|quads|glutes,calves|bodyweight|squat|Land soft and reset|bw
Pistol Squat|quads|glutes|bodyweight|squat|One leg, hold something if needed|bw
Sissy Squat|quads||bodyweight|squat|Knees forward, lean back|bw
Wall Sit|quads||bodyweight|plank|Thighs level, back on wall|time
Leg Press|quads|glutes,hamstrings|machine|legpress|Feet shoulder width, lower to 90 degrees or a bit deeper
Single Leg Press|quads|glutes|machine|legpress|One leg, keep hips level
Horizontal Leg Press|quads|glutes|machine|legpress|Push the plate away smoothly
Leg Extension|quads||machine|legext|Pad on lower shin, squeeze at the top
Single Leg Extension|quads||machine|legext|One side at a time, even out your legs
Walking Lunge|quads|glutes,hamstrings|dumbbell|lunge|Long step, back knee near floor
Reverse Lunge|quads|glutes|dumbbell|lunge|Step back, drive through front heel
Forward Lunge|quads|glutes|dumbbell|lunge|Step out and push back
Barbell Lunge|quads|glutes|barbell|lunge|Upright torso, steady steps
Lateral Lunge|glutes|quads|dumbbell|lunge|Sit into one hip, other leg straight
Curtsy Lunge|glutes|quads|dumbbell|lunge|Step behind and across
Bulgarian Split Squat|quads|glutes|dumbbell|lunge|Rear foot on bench, drop straight down
Smith Split Squat|quads|glutes|smith|lunge|Stable way to load one leg
Step-Up|quads|glutes|dumbbell|lunge|Drive through the top foot
Skater Squat|quads|glutes|bodyweight|lunge|Back knee to pad, no foot touch|bw
Nordic Hamstring Curl|hamstrings||bodyweight|legcurl|Lower as slowly as you can|bw
Lying Leg Curl|hamstrings|calves|machine|legcurl|Hips down, curl to glutes
Seated Leg Curl|hamstrings||machine|legcurl|Lean forward slightly, full stretch
Standing Leg Curl|hamstrings||machine|legcurl|One leg, squeeze at top
Swiss Ball Leg Curl|hamstrings|glutes|other|legcurl|Hips up, roll ball in|bw
Slider Leg Curl|hamstrings|glutes|bodyweight|legcurl|Slide heels out slowly|bw
Cable Leg Curl|hamstrings||cable|legcurl|Ankle cuff, controlled
Band Leg Curl|hamstrings||band|legcurl|Anchor low, curl in
Romanian Deadlift|hamstrings|glutes,lowerback|barbell|hinge|Soft knees, hips back until hamstrings stretch
Dumbbell Romanian Deadlift|hamstrings|glutes|dumbbell|hinge|Dumbbells slide down the thighs
Single Leg Romanian Deadlift|hamstrings|glutes|dumbbell|hinge|Hips square, reach back
Smith Romanian Deadlift|hamstrings|glutes|smith|hinge|Fixed path, push hips back
Stiff Leg Deadlift|hamstrings|glutes,lowerback|barbell|hinge|Legs nearly straight, flat back
Glute Ham Raise|hamstrings|glutes|machine|legcurl|Body straight from knees up|bw
Barbell Hip Thrust|glutes|hamstrings|barbell|thrust|Upper back on bench, chin tucked, squeeze
Machine Hip Thrust|glutes|hamstrings|machine|thrust|Full lockout, pause
Smith Hip Thrust|glutes|hamstrings|smith|thrust|Pad the bar, drive heels
Dumbbell Hip Thrust|glutes|hamstrings|dumbbell|thrust|Weight on hips
Glute Bridge|glutes|hamstrings|bodyweight|thrust|Floor bridge, squeeze hard|bw
Single Leg Glute Bridge|glutes|hamstrings|bodyweight|thrust|Keep hips level|bw
Cable Pull-Through|glutes|hamstrings|cable|hinge|Rope between legs, snap hips forward
Cable Glute Kickback|glutes||cable|abduct|Drive heel back, no lower-back arch
Machine Glute Kickback|glutes||machine|abduct|Push back and squeeze
Hip Abduction Machine|glutes||machine|abduct|Push knees out, slow return
Hip Adduction Machine|glutes|quads|machine|abduct|Squeeze knees together
Banded Lateral Walk|glutes||band|abduct|Stay low, small steps|bw
Frog Pump|glutes||bodyweight|thrust|Soles together, short hard reps|bw
Kettlebell Swing|glutes|hamstrings,lowerback,abs|kettlebell|hinge|Snap hips, arms just guide
Copenhagen Plank|glutes|abs,quads|bodyweight|plank|Top leg on bench, lift hips|time
Standing Calf Raise|calves||machine|calf|Deep stretch, pause at the top
Seated Calf Raise|calves||machine|calf|Knees bent, slow reps
Leg Press Calf Raise|calves||machine|calf|Balls of feet on the edge
Smith Calf Raise|calves||smith|calf|Stand on a plate for stretch
Dumbbell Calf Raise|calves||dumbbell|calf|One or both legs on a step
Barbell Calf Raise|calves||barbell|calf|Stay balanced, rise high
Single Leg Calf Raise|calves||bodyweight|calf|Hold support, full range|bw
Donkey Calf Raise|calves||machine|calf|Hinged over, big stretch
Tibialis Raise|calves||bodyweight|calf|Lift toes to shins, helps your shins for kicking|bw
Jump Rope|calves|cardio|other|cardio|Small bounces on balls of feet|cardio
Plank|abs|shoulders|bodyweight|plank|Elbows under shoulders, squeeze everything|time
Side Plank|abs|shoulders|bodyweight|plank|Hips high, body straight|time
Hollow Hold|abs||bodyweight|plank|Lower back glued down|time
Crunch|abs||bodyweight|crunch|Ribs toward hips|bw
Bicycle Crunch|abs||bodyweight|crunch|Elbow toward opposite knee, slow|bw
Decline Sit-Up|abs||bodyweight|crunch|Curl up one segment at a time|bw
Sit-Up|abs||bodyweight|crunch|Feet down, full range|bw
V-Up|abs||bodyweight|crunch|Hands and feet meet|bw
Cable Crunch|abs||cable|crunch|Kneel, curl elbows to knees
Machine Crunch|abs||machine|crunch|Move your ribs, not your arms
Hanging Leg Raise|abs|forearms|bodyweight|legraise|Tilt pelvis up, no swing|bw
Hanging Knee Raise|abs|forearms|bodyweight|legraise|Knees to chest|bw
Captain's Chair Knee Raise|abs||machine|legraise|Back on pad, curl hips up|bw
Lying Leg Raise|abs||bodyweight|legraise|Lower back stays down|bw
Toes to Bar|abs|back,forearms|bodyweight|legraise|Controlled swing, toes touch bar|bw
Flutter Kicks|abs||bodyweight|legraise|Small fast kicks, back flat|time
Ab Wheel Rollout|abs|back,shoulders|other|plank|Brace hard, go only as far as you control|bw
Dead Bug|abs||bodyweight|plank|Opposite arm and leg, back flat|bw
Mountain Climbers|abs|cardio,shoulders|bodyweight|condition|Drive knees, hips low|time
Russian Twist|abs||other|rotate|Rotate the ribs, not just hands
Cable Woodchopper|abs||cable|rotate|Pivot and rotate from the trunk
Pallof Press|abs||cable|rotate|Press out and resist the twist
Landmine Rotation|abs|shoulders|barbell|rotate|Arc side to side, great for striking
Med Ball Rotational Throw|abs|shoulders,muaythai|other|rotate|Throw from the hips into a wall|bw
Med Ball Slam|abs|back,shoulders|other|condition|Reach high, slam hard|bw
Dumbbell Side Bend|abs||dumbbell|rotate|One dumbbell, bend and return
Neck Flexion|neck||other|neck|Lying face up, chin to chest, very light
Neck Extension|neck|traps|other|neck|Face down, lift head gently
Neck Side Flexion|neck||other|neck|Lying on side, ear toward shoulder
Neck Harness Extension|neck|traps|other|neck|Slow reps with light plate
Neck Machine|neck||machine|neck|Smooth reps, all four directions
Band Neck Isometric|neck||band|neck|Hold head still against the band|time
Neck Bridge Isometric|neck|traps|bodyweight|neck|Advanced, build up very carefully|time
Treadmill Run|cardio|quads,calves|machine|cardio|Easy pace you can talk at|cardio
Treadmill Incline Walk|cardio|glutes,calves|machine|cardio|Do not hang on the rails|cardio
Outdoor Run|cardio|quads,calves|bodyweight|cardio|Relaxed shoulders, steady breathing|cardio
Sprints|cardio|hamstrings,glutes,calves|bodyweight|cardio|Warm up well first|cardio
Walking|cardio|calves|bodyweight|cardio|Counts toward your steps|cardio
Stationary Bike|cardio|quads|machine|cardio|Seat at hip height|cardio
Assault Bike|cardio|quads,shoulders|machine|cardio|Push and pull, great intervals|cardio
Rowing Machine|cardio|back,quads|machine|cardio|Legs, hips, arms in that order|cardio
Elliptical|cardio|quads,glutes|machine|cardio|Smooth full stride|cardio
Stair Climber|cardio|glutes,quads,calves|machine|cardio|Stand tall|cardio
Ski Erg|cardio|back,triceps,abs|machine|cardio|Hinge and pull down hard|cardio
Swimming|cardio|back,shoulders|bodyweight|cardio|Long relaxed strokes|cardio
Cycling Outdoor|cardio|quads|other|cardio|Steady cadence|cardio
Power Clean|back|traps,glutes,quads|barbell|power|Explode from the hips, catch in a quarter squat
Hang Clean|back|traps,glutes,quads|barbell|power|From above knees, jump and catch
Clean and Press|shoulders|glutes,back,quads|barbell|power|Clean, reset, press
Snatch Grip High Pull|traps|back,shoulders|barbell|power|Hips first, elbows high
Kettlebell Clean|glutes|forearms,shoulders|kettlebell|power|Tame the arc, soft catch
Kettlebell Snatch|shoulders|glutes,back|kettlebell|power|Punch through at the top
Turkish Get-Up|abs|shoulders,glutes|kettlebell|power|Eyes on the bell, move slowly
Thruster|quads|shoulders,glutes|barbell|condition|Front squat into press
Dumbbell Thruster|quads|shoulders|dumbbell|condition|One fluid rep
Wall Ball|quads|shoulders,cardio|other|condition|Squat and throw to target|bw
Burpee|cardio|chest,quads,abs|bodyweight|condition|Chest down, jump up|bw
Box Jump|quads|glutes,calves|other|condition|Step down, do not rebound|bw
Broad Jump|glutes|quads|bodyweight|condition|Swing arms, land quietly|bw
Battle Ropes|cardio|shoulders,abs|other|condition|Waves from the shoulders|time
Sled Push|quads|glutes,calves,cardio|other|condition|Low angle, drive the ground|time
Sled Pull|back|hamstrings,cardio|other|condition|Walk back with tight core|time
Tire Flip|back|glutes,quads|other|condition|Hips low, drive into the tire|bw
Jumping Jacks|cardio|calves|bodyweight|condition|Easy warm-up|time
High Knees|cardio|abs|bodyweight|condition|Quick light feet|time
Muay Thai Class|muaythai|cardio|other|thai|Any class or session, logged in rounds|rounds
Shadowboxing|muaythai|cardio,shoulders|bodyweight|thai|Stay in stance, snap and return|rounds
Heavy Bag Rounds|muaythai|cardio,shoulders,abs|other|thai|Combos, then angle off|rounds
Pad Work|muaythai|cardio,abs|other|thai|Sharp technique, listen to the holder|rounds
Clinch Work|muaythai|neck,back,cardio|other|thai|Posture up, control the head|rounds
Sparring|muaythai|cardio|other|thai|Controlled power, protect your partner|rounds
Technique Drills|muaythai|cardio|bodyweight|thai|Slow and precise|rounds
Teep Drill|muaythai|abs,quads|other|thai|Lift knee, push with hips, return to stance|rounds
Roundhouse Kick Drill|muaythai|glutes,abs,cardio|other|thai|Turn the hip over, pivot the foot|rounds
Knee Drill|muaythai|abs,glutes|other|thai|Pull down as you drive the knee|rounds
Elbow Drill|muaythai|shoulders,abs|other|thai|Short tight arcs, guard stays up|rounds
Skip Rope Rounds|muaythai|calves,cardio|other|thai|Classic warm-up rounds|rounds
Kick Checks|muaythai|abs,glutes|bodyweight|thai|Knee up and out to meet the kick|rounds
Switch Kick Reps|muaythai|quads,glutes,cardio|bodyweight|condition|Fast switch, full hip turn|bw
`;
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const list=DATA.trim().split('\n').map(l=>{const [name,p,s,eq,pat,cue,type]=l.split('|');
  return {id:slug(name),name,primary:p,secondary:s?s.split(','):[],equipment:eq,pattern:pat,cue,type:type||'wr',mistakes:PATTERNS[pat]||[]};});
window.LIB={list,PATTERNS,slug,
  muscles:{chest:'Chest',back:'Back',lowerback:'Lower back',shoulders:'Shoulders',traps:'Traps',neck:'Neck',biceps:'Biceps',triceps:'Triceps',forearms:'Forearms',abs:'Abs',quads:'Quads',hamstrings:'Hamstrings',glutes:'Glutes',calves:'Calves',cardio:'Cardio',muaythai:'Muay Thai'},
  equipment:{barbell:'Barbell',dumbbell:'Dumbbell',cable:'Cable',machine:'Machine',bodyweight:'Bodyweight',smith:'Smith',kettlebell:'Kettlebell',band:'Band',other:'Other'},
  /* weekly hard-set ranges: a common hypertrophy rule of thumb, not a prescription */
  targets:{chest:[10,18],back:[12,20],shoulders:[10,18],biceps:[8,16],triceps:[8,16],quads:[10,18],hamstrings:[8,14],glutes:[8,16],calves:[6,14],abs:[6,14],traps:[4,12],forearms:[4,10],lowerback:[3,10],neck:[2,8]},
  best:{chest:['barbell-bench-press','incline-dumbbell-press','cable-fly','chest-dip'],back:['pull-up','lat-pulldown','barbell-row','seated-cable-row'],lowerback:['back-extension','romanian-deadlift','bird-dog'],shoulders:['overhead-press','dumbbell-lateral-raise','cable-lateral-raise','face-pull'],traps:['dumbbell-shrug','barbell-shrug','face-pull'],neck:['neck-flexion','neck-extension','neck-side-flexion'],biceps:['incline-dumbbell-curl','ez-bar-curl','hammer-curl','cable-curl'],triceps:['overhead-cable-extension','rope-pushdown','close-grip-bench-press','skull-crusher'],forearms:['farmer-s-carry','wrist-curl','reverse-curl','dead-hang'],abs:['hanging-leg-raise','cable-crunch','pallof-press','ab-wheel-rollout'],quads:['back-squat','hack-squat','leg-press','leg-extension','bulgarian-split-squat'],hamstrings:['romanian-deadlift','seated-leg-curl','lying-leg-curl','nordic-hamstring-curl'],glutes:['barbell-hip-thrust','bulgarian-split-squat','romanian-deadlift','cable-glute-kickback'],calves:['standing-calf-raise','seated-calf-raise','tibialis-raise','jump-rope']}
};
})();
