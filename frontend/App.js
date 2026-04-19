/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║         FITFORGE AI — REACT NATIVE (EXPO GO) FRONTEND           ║
 * ║  Mirrors: FitForge_AI_App.html exactly                          ║
 * ║  Backend:  fitforge_backend.cpp  (C++ REST API on port 3000)    ║
 * ╚══════════════════════════════════════════════════════════════════╝
 *
 * HOW TO RUN:
 *   1. Replace BASE_URL below with your laptop's local IP
 *      e.g. "http://192.168.1.5:3000"  (run `ipconfig` on Windows to find it)
 *   2. npm install  (inside this folder)
 *   3. npx expo start
 *   4. Scan QR code in Expo Go app on your phone
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, Animated, Dimensions, SafeAreaView,
  StatusBar, ActivityIndicator, Alert, Platform, KeyboardAvoidingView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Stop, Line, Polygon, Polyline } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── CONFIG ──────────────────────────────────────────────────────────────────
// !! CHANGE THIS TO YOUR PC's LOCAL IP WHERE C++ BACKEND IS RUNNING !!
const BASE_URL = 'http://192.168.1.100:3000';

// ─── THEME (matches HTML CSS variables exactly) ───────────────────────────────
const T = {
  ink:    '#0a0a0f',
  ink2:   '#111118',
  ink3:   '#181822',
  ink4:   '#1e1e2e',
  panel:  '#13131d',
  border: 'rgba(255,255,255,0.07)',
  border2:'rgba(255,255,255,0.12)',
  flame:  '#ff4d00',
  flame2: '#ff7a3d',
  mint:   '#00e5b0',
  sky:    '#4da6ff',
  gold:   '#f5c842',
  rose:   '#ff4b8b',
  text:   '#f0f0f8',
  text2:  '#9898b8',
  text3:  '#5a5a7a',
};

const { width: SW } = Dimensions.get('window');

// ─── WORKOUT DATA (mirrors HTML workoutGrid) ──────────────────────────────────
const WORKOUTS = [
  { id:1, emoji:'🏋️', name:'Push Day',         tag:'Strength', tagKey:'strength', meta:'45 min · 420 kcal', color:T.sky },
  { id:2, emoji:'🏃', name:'5K Run',            tag:'Cardio',   tagKey:'cardio',   meta:'30 min · 310 kcal', color:T.mint },
  { id:3, emoji:'⚡', name:'HIIT Blast',        tag:'HIIT',     tagKey:'hiit',     meta:'25 min · 380 kcal', color:T.flame },
  { id:4, emoji:'🧘', name:'Yoga Flow',         tag:'Yoga',     tagKey:'yoga',     meta:'40 min · 160 kcal', color:T.gold },
  { id:5, emoji:'💪', name:'Pull Day',          tag:'Strength', tagKey:'strength', meta:'50 min · 450 kcal', color:T.sky },
  { id:6, emoji:'🚴', name:'Cycling',           tag:'Cardio',   tagKey:'cardio',   meta:'45 min · 480 kcal', color:T.mint },
  { id:7, emoji:'🔥', name:'Tabata Core',       tag:'HIIT',     tagKey:'hiit',     meta:'20 min · 290 kcal', color:T.flame },
  { id:8, emoji:'🌿', name:'Stretch & Recover', tag:'Yoga',     tagKey:'yoga',     meta:'30 min · 90 kcal',  color:T.gold },
];

// ─── MINI RING (SVG donut for macros) ────────────────────────────────────────
function MiniRing({ pct, color, size=60 }) {
  const r = (size-8)/2, circ = 2*Math.PI*r;
  return (
    <Svg width={size} height={size}>
      <Circle cx={size/2} cy={size/2} r={r} fill="none" stroke={T.ink3} strokeWidth={6}/>
      <Circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={6}
        strokeDasharray={circ} strokeDashoffset={circ*(1-pct)}
        strokeLinecap="round" rotation="-90" origin={`${size/2},${size/2}`}/>
    </Svg>
  );
}

// ─── PROGRESS RING (hero card) ────────────────────────────────────────────────
function ProgressRing({ pct }) {
  const r=55, circ=2*Math.PI*r;
  return (
    <View style={{width:130,height:130,alignItems:'center',justifyContent:'center'}}>
      <Svg width={130} height={130} style={{position:'absolute'}}>
        <Defs>
          <SvgGrad id="rg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={T.flame}/>
            <Stop offset="100%" stopColor={T.flame2}/>
          </SvgGrad>
        </Defs>
        <Circle cx={65} cy={65} r={r} fill="none" stroke={T.ink4} strokeWidth={10}/>
        <Circle cx={65} cy={65} r={r} fill="none" stroke={T.flame} strokeWidth={10}
          strokeDasharray={circ} strokeDashoffset={circ*(1-pct)}
          strokeLinecap="round" rotation="-90" origin="65,65"/>
      </Svg>
      <Text style={styles.ringPct}>{Math.round(pct*100)}%</Text>
      <Text style={styles.ringSub}>DAILY GOAL</Text>
    </View>
  );
}

// ─── SIMPLE LINE CHART ────────────────────────────────────────────────────────
function SimpleLineChart({ data, color, labels, height=120 }) {
  if (!data || data.length < 2) return null;
  const W=SW-80, H=height, pad={t:10,b:28,l:4,r:4};
  const gW=W-pad.l-pad.r, gH=H-pad.t-pad.b;
  const min=Math.min(...data), max=Math.max(...data);
  const xS=i=>pad.l+(i/(data.length-1))*gW;
  const yS=v=>pad.t+gH-((v-min)/(max-min||1))*gH;
  const pts=data.map((v,i)=>`${xS(i)},${yS(v)}`).join(' ');
  return (
    <Svg width={W} height={H}>
      <Polyline points={pts} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round"/>
      {data.map((v,i)=>(
        <Circle key={i} cx={xS(i)} cy={yS(v)} r={4} fill={color}/>
      ))}
    </Svg>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  SCREENS
// ═══════════════════════════════════════════════════════════════════════════════

// ── ONBOARDING ────────────────────────────────────────────────────────────────
function OnboardScreen({ onDone }) {
  const [name,setName]=useState('');
  const [age,setAge]=useState('');
  const [gender,setGender]=useState('Male');
  const [weight,setWeight]=useState('');
  const [height,setHeight]=useState('');
  const [goal,setGoal]=useState('Fat Loss');

  const genders=['Male','Female','Other'];
  const goals=['Fat Loss','Muscle Gain','Endurance','Stay Fit'];

  const start = async () => {
    if (!name||!age||!weight||!height) { Alert.alert('Missing fields','Please fill all fields'); return; }
    const user = { name, age:parseInt(age), gender, weight:parseFloat(weight), height:parseFloat(height), goal, streak:0, totalWorkouts:0 };
    try {
      // Register user in C++ backend
      const r = await fetch(`${BASE_URL}/api/users`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ name, age:parseInt(age), gender, weight:parseFloat(weight), height:parseFloat(height), goal })
      });
      const data = await r.json();
      if (data.id) user.id = data.id;
    } catch(e) { /* backend offline — demo mode */ }
    await AsyncStorage.setItem('fitforge_user', JSON.stringify(user));
    onDone(user);
  };

  const quickStart = async () => {
    const demo = { name:'Alex Johnson', age:27, gender:'Male', weight:74.5, height:178, goal:'Fat Loss', streak:14, totalWorkouts:47, id:1 };
    await AsyncStorage.setItem('fitforge_user', JSON.stringify(demo));
    onDone(demo);
  };

  return (
    <LinearGradient colors={[T.ink, T.ink2]} style={styles.onboard}>
      <StatusBar barStyle="light-content"/>
      <Text style={styles.onboardLogo}>⚡ FitForge</Text>
      <Text style={styles.onboardTag}>Your AI-powered fitness companion.{'\n'}Built for results.</Text>
      <ScrollView style={{width:'100%'}} showsVerticalScrollIndicator={false}>
        <View style={styles.onboardForm}>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Your Name</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="e.g. Arjun Kumar" placeholderTextColor={T.text3}/>
          </View>
          <View style={styles.row}>
            <View style={{flex:1,marginRight:8}}>
              <Text style={styles.label}>Age</Text>
              <TextInput style={styles.input} value={age} onChangeText={setAge} keyboardType="numeric" placeholder="24" placeholderTextColor={T.text3}/>
            </View>
            <View style={{flex:1}}>
              <Text style={styles.label}>Gender</Text>
              <View style={styles.chipRow}>
                {genders.map(g=>(
                  <TouchableOpacity key={g} style={[styles.miniChip,gender===g&&styles.miniChipActive]} onPress={()=>setGender(g)}>
                    <Text style={[styles.miniChipTxt,gender===g&&{color:T.flame}]}>{g}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
          <View style={styles.row}>
            <View style={{flex:1,marginRight:8}}>
              <Text style={styles.label}>Weight (kg)</Text>
              <TextInput style={styles.input} value={weight} onChangeText={setWeight} keyboardType="numeric" placeholder="72" placeholderTextColor={T.text3}/>
            </View>
            <View style={{flex:1}}>
              <Text style={styles.label}>Height (cm)</Text>
              <TextInput style={styles.input} value={height} onChangeText={setHeight} keyboardType="numeric" placeholder="175" placeholderTextColor={T.text3}/>
            </View>
          </View>
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Primary Goal</Text>
            <View style={styles.chipRow}>
              {goals.map(g=>(
                <TouchableOpacity key={g} style={[styles.miniChip,goal===g&&styles.miniChipActive]} onPress={()=>setGoal(g)}>
                  <Text style={[styles.miniChipTxt,goal===g&&{color:T.flame}]}>{g}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <TouchableOpacity onPress={start}>
            <LinearGradient colors={[T.flame,T.flame2]} style={styles.onboardBtn}>
              <Text style={styles.onboardBtnTxt}>Start My Journey →</Text>
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity onPress={quickStart} style={{marginTop:12,alignItems:'center'}}>
            <Text style={{color:T.text3,fontSize:13,textDecorationLine:'underline'}}>Skip for now (use demo data)</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

// ── HOME TAB ──────────────────────────────────────────────────────────────────
function HomeTab({ user, onNavigate }) {
  const [water, setWater] = useState(1800);
  const [exercises, setExercises] = useState([
    { name:'Morning Run 5K',   meta:'28 min · 310 kcal', done:true  },
    { name:'Bench Press',      meta:'4×12 · 70 kg',       done:false, current:true },
    { name:'Cable Rows',       meta:'3×15 · 60 kg',       done:false },
    { name:'Shoulder Press',   meta:'4×10 · 50 kg',       done:false },
    { name:'Yoga Cooldown',    meta:'10 min · Stretch',   done:false },
  ]);

  const name = user.name.split(' ')[0];
  const today = new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
  const bmi = (user.weight / ((user.height/100)**2)).toFixed(1);
  const stepPct = 0.845;

  const toggleEx = (i) => {
    const updated = [...exercises];
    updated[i].done = !updated[i].done;
    updated[i].current = false;
    setExercises(updated);
  };

  return (
    <ScrollView style={{flex:1,backgroundColor:T.ink}} contentContainerStyle={{paddingBottom:16}}>
      {/* Greeting */}
      <View style={styles.section}>
        <Text style={styles.dateText}>{today.toUpperCase()}</Text>
        <Text style={styles.greetName}>Hey, {name} 👋</Text>
        <Text style={styles.greetSub}>You're on a {user.streak||14}-day streak. Keep it up!</Text>
      </View>

      {/* Hero Card */}
      <View style={[styles.card, styles.heroCard]}>
        <View style={styles.heroGrid}>
          <View style={{flex:1}}>
            {[
              {icon:'🏃', val:'8,452',  label:'Steps · Goal 10K',     color:'hsi-green'},
              {icon:'🔥', val:'1,247',  label:'kcal Burned',           color:'hsi-flame'},
              {icon:'❤️', val:'72 bpm', label:'Heart Rate · Normal',   color:'hsi-sky'},
              {icon:'😴', val:'7h 23m', label:'Sleep · Good',          color:'hsi-gold'},
            ].map((s,i)=>(
              <View key={i} style={styles.heroStatItem}>
                <View style={[styles.hsiIcon,{backgroundColor:['rgba(0,229,176,0.15)','rgba(255,77,0,0.15)','rgba(77,166,255,0.15)','rgba(245,200,66,0.15)'][i]}]}>
                  <Text style={{fontSize:16}}>{s.icon}</Text>
                </View>
                <View>
                  <Text style={styles.hsiVal}>{s.val}</Text>
                  <Text style={styles.hsiLabel}>{s.label}</Text>
                </View>
              </View>
            ))}
          </View>
          <ProgressRing pct={stepPct}/>
        </View>
      </View>

      {/* AI Insight */}
      <View style={styles.aiPill}>
        <View style={styles.aiDot}/>
        <Text style={styles.aiPillTxt}>
          <Text style={{color:T.mint,fontWeight:'700'}}>AI Insight: </Text>
          Your HRV is excellent today — great day to push intensity. Calorie deficit this week:{' '}
          <Text style={{color:T.mint,fontWeight:'700'}}>-3,450 kcal</Text>. Predicted weight loss:{' '}
          <Text style={{color:T.mint,fontWeight:'700'}}>0.5 kg</Text>.
        </Text>
      </View>

      {/* Quick Stats Grid */}
      <View style={styles.qsGrid}>
        {[
          { icon:'💪', val:'47',    label:'Workouts Done', barW:0.78, barColor:[T.flame,T.flame2] },
          { icon:'💧', val:`${(water/1000).toFixed(1)}L`, label:'Water · 2.5L goal', barW:water/2500, barColor:[T.mint,'#00c4d4'] },
          { icon:'📏', val:bmi,    label:'BMI · Normal',  barW:0.5,  barColor:[T.sky,'#7b61ff'] },
          { icon:'🎯', val:'73%',  label:'Goal Progress', barW:0.73, barColor:[T.gold,T.flame2] },
        ].map((s,i)=>(
          <View key={i} style={styles.qsCard}>
            <Text style={{fontSize:26,marginBottom:4}}>{s.icon}</Text>
            <Text style={styles.qsVal}>{s.val}</Text>
            <Text style={styles.qsLabel}>{s.label}</Text>
            <View style={styles.qsBarWrap}>
              <LinearGradient colors={s.barColor} style={[styles.qsBar,{width:`${Math.round(s.barW*100)}%`}]}/>
            </View>
          </View>
        ))}
      </View>

      {/* Macros */}
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Today's Macros</Text>
        <TouchableOpacity onPress={()=>onNavigate('nutrition')}>
          <Text style={styles.sectionLink}>Log Meal →</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.macroRow}>
        {[
          {label:'PROTEIN',pct:0.72,val:'108g',color:T.sky},
          {label:'CARBS',  pct:0.55,val:'165g',color:T.flame},
          {label:'FAT',    pct:0.3, val:'30g', color:T.gold},
        ].map((m,i)=>(
          <View key={i} style={styles.macroMini}>
            <MiniRing pct={m.pct} color={m.color}/>
            <Text style={[styles.macroVal,{color:m.color}]}>{m.val}</Text>
            <Text style={styles.macroLabel}>{m.label}</Text>
          </View>
        ))}
      </View>

      {/* Today's Workout */}
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Today's Plan</Text>
        <View style={styles.aiBadge}><Text style={styles.aiBadgeTxt}>AI Generated</Text></View>
      </View>
      <View style={styles.card}>
        <LinearGradient colors={['rgba(255,77,0,0.15)','rgba(255,77,0,0.05)']} style={styles.twHeader}>
          <Text style={styles.twTitle}>Upper Body + Cardio</Text>
          <Text style={styles.twSub}>⏱ 55 min · 🔥 580 kcal est.</Text>
        </LinearGradient>
        {exercises.map((ex,i)=>(
          <TouchableOpacity key={i} style={styles.twEx} onPress={()=>toggleEx(i)}>
            <View style={[styles.twCheck, ex.done&&styles.twCheckDone, ex.current&&!ex.done&&styles.twCheckCurrent]}>
              {ex.done && <Text style={{color:'#000',fontSize:11,fontWeight:'700'}}>✓</Text>}
            </View>
            <Text style={[styles.twExName, ex.done&&{textDecorationLine:'line-through',color:T.text3}]}>{ex.name}</Text>
            <Text style={styles.twExMeta}>{ex.meta}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.startBtn}>
          <LinearGradient colors={[T.flame,T.flame2]} style={styles.startBtnGrad}>
            <Text style={styles.startBtnTxt}>▶ Continue Workout</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* Water */}
      <View style={styles.sectionHead}><Text style={styles.sectionTitle}>Hydration</Text></View>
      <View style={styles.row}>
        {[250,500,1000].map(ml=>(
          <TouchableOpacity key={ml} style={styles.waterBtn} onPress={()=>setWater(w=>Math.min(w+ml,4000))}>
            <Text style={{color:T.mint,fontWeight:'700',fontSize:14}}>+{ml<1000?ml+'ml':'1L'}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

// ── WORKOUT TAB ───────────────────────────────────────────────────────────────
function WorkoutTab({ user }) {
  const [filter, setFilter] = useState('all');
  const [loggedWorkout, setLoggedWorkout] = useState(null);
  const [loading, setLoading] = useState(false);

  const filters = ['all','strength','cardio','hiit','yoga'];
  const filtered = filter==='all' ? WORKOUTS : WORKOUTS.filter(w=>w.tagKey===filter);

  const logWorkout = async (w) => {
    if (!user.id) { Alert.alert('Demo Mode','Backend not connected. Run C++ server first.'); return; }
    setLoading(true);
    try {
      const r = await fetch(`${BASE_URL}/api/workouts`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ userId:user.id, type:w.tagKey==='strength'?'strength':'cardio',
          exerciseName:w.name, durationMin:parseInt(w.meta), sets:4, reps:12, weightKg:0,
          distanceKm:0, avgHeartRate:140 })
      });
      const data = await r.json();
      setLoggedWorkout(w.name);
      Alert.alert('✅ Logged!', `${w.name} saved to your backend!`);
    } catch(e) {
      Alert.alert('Backend Offline', 'C++ server not reachable. Check BASE_URL in App.js');
    }
    setLoading(false);
  };

  return (
    <ScrollView style={{flex:1,backgroundColor:T.ink}} contentContainerStyle={{padding:16,paddingBottom:90}}>
      <Text style={styles.greetName}>Workout Library</Text>
      <Text style={[styles.greetSub,{marginBottom:16}]}>AI-curated for your goals</Text>

      {/* Today hero */}
      <View style={[styles.card,{flexDirection:'row',alignItems:'center',marginBottom:16}]}>
        <Text style={{fontSize:40,marginRight:12}}>🔥</Text>
        <View style={{flex:1}}>
          <Text style={styles.twTitle}>Today: Upper Body</Text>
          <Text style={styles.twSub}>4 exercises · 55 min</Text>
        </View>
        <TouchableOpacity onPress={()=>logWorkout(WORKOUTS[0])}>
          <LinearGradient colors={[T.flame,T.flame2]} style={{paddingHorizontal:14,paddingVertical:8,borderRadius:10}}>
            <Text style={{color:'#fff',fontWeight:'700',fontSize:13}}>Start</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* Filters */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:16}}>
        {filters.map(f=>(
          <TouchableOpacity key={f} style={[styles.filterChip,filter===f&&styles.filterChipActive]} onPress={()=>setFilter(f)}>
            <Text style={[styles.filterChipTxt,filter===f&&{color:T.flame}]}>{f.charAt(0).toUpperCase()+f.slice(1)}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Grid */}
      <View style={styles.wgGrid}>
        {filtered.map(w=>(
          <TouchableOpacity key={w.id} style={styles.wgCard} onPress={()=>logWorkout(w)}>
            <View style={[styles.wgThumb,{backgroundColor:w.color+'22'}]}>
              <Text style={{fontSize:36}}>{w.emoji}</Text>
            </View>
            <View style={{padding:10}}>
              <View style={[styles.tagBadge,{backgroundColor:w.color+'22'}]}>
                <Text style={[styles.tagBadgeTxt,{color:w.color}]}>{w.tag.toUpperCase()}</Text>
              </View>
              <Text style={styles.wgName}>{w.name}</Text>
              <Text style={styles.wgMeta}>{w.meta}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
      {loading && <ActivityIndicator color={T.flame} style={{marginTop:16}}/>}
    </ScrollView>
  );
}

// ── NUTRITION TAB ─────────────────────────────────────────────────────────────
function NutritionTab({ user }) {
  const [meals, setMeals] = useState([
    { emoji:'🥣', name:'Oatmeal + Banana',      time:'Breakfast · 7:30 AM', kcal:385 },
    { emoji:'🍗', name:'Grilled Chicken + Rice', time:'Lunch · 1:00 PM',     kcal:620 },
    { emoji:'🥤', name:'Protein Shake',          time:'Snack · 4:00 PM',     kcal:180 },
  ]);
  const [mealName, setMealName]   = useState('');
  const [mealCal, setMealCal]     = useState('');
  const [mealProt, setMealProt]   = useState('');
  const [mealCarb, setMealCarb]   = useState('');
  const [mealType, setMealType]   = useState('Breakfast');

  const totalCal = meals.reduce((s,m)=>s+m.kcal,0);
  const goalCal  = 2200;
  const calPct   = Math.min(totalCal/goalCal,1);

  const logMeal = async () => {
    if (!mealName||!mealCal) { Alert.alert('Missing fields'); return; }
    const newMeal = { emoji:'🍽️', name:mealName, time:`${mealType} · now`, kcal:parseInt(mealCal) };
    setMeals(prev=>[...prev,newMeal]);
    // Send to C++ backend
    if (user.id) {
      try {
        await fetch(`${BASE_URL}/api/nutrition`, {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({
            userId:user.id, mealName, mealType,
            calories:parseInt(mealCal), proteinG:parseFloat(mealProt||0),
            carbsG:parseFloat(mealCarb||0), fatG:0,
            date:new Date().toISOString().split('T')[0]
          })
        });
        Alert.alert('✅ Logged!','Meal saved to backend!');
      } catch(e) { Alert.alert('Saved locally','Backend offline - saved locally only'); }
    }
    setMealName(''); setMealCal(''); setMealProt(''); setMealCarb('');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={{flex:1}}>
      <ScrollView style={{flex:1,backgroundColor:T.ink}} contentContainerStyle={{padding:16,paddingBottom:90}}>
        <Text style={styles.greetName}>Nutrition</Text>
        <Text style={[styles.greetSub,{marginBottom:16}]}>Track your fuel</Text>

        {/* Calorie donut */}
        <View style={[styles.card,{alignItems:'center',flexDirection:'row',gap:20,padding:20}]}>
          <View style={{alignItems:'center',justifyContent:'center',width:110,height:110}}>
            <Svg width={110} height={110} style={{position:'absolute'}}>
              <Circle cx={55} cy={55} r={44} fill="none" stroke={T.ink4} strokeWidth={10}/>
              <Circle cx={55} cy={55} r={44} fill="none" stroke={T.flame} strokeWidth={10}
                strokeDasharray={276.5} strokeDashoffset={276.5*(1-calPct)}
                strokeLinecap="round" rotation="-90" origin="55,55"/>
            </Svg>
            <Text style={{color:T.text,fontWeight:'800',fontSize:18}}>{totalCal.toLocaleString()}</Text>
            <Text style={{color:T.text3,fontSize:11}}>of {goalCal}</Text>
          </View>
          <View style={{flex:1,gap:8}}>
            {[
              {label:'Remaining', val:`${goalCal-totalCal} kcal`, color:T.mint},
              {label:'Protein',   val:'108g / 150g',             color:T.sky},
              {label:'Carbs',     val:'165g / 220g',             color:T.flame2},
              {label:'Fat',       val:'30g / 60g',               color:T.gold},
            ].map((s,i)=>(
              <View key={i} style={{flexDirection:'row',justifyContent:'space-between'}}>
                <Text style={{color:T.text3,fontSize:12}}>{s.label}</Text>
                <Text style={{color:s.color,fontSize:12,fontWeight:'700'}}>{s.val}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Meal log */}
        <View style={styles.sectionHead}><Text style={styles.sectionTitle}>Today's Meals</Text></View>
        {meals.map((m,i)=>(
          <View key={i} style={[styles.card,{flexDirection:'row',alignItems:'center',padding:14,marginBottom:8}]}>
            <Text style={{fontSize:28,marginRight:12}}>{m.emoji}</Text>
            <View style={{flex:1}}>
              <Text style={{color:T.text,fontWeight:'600',fontSize:14}}>{m.name}</Text>
              <Text style={{color:T.text3,fontSize:12,marginTop:2}}>{m.time}</Text>
            </View>
            <Text style={{color:T.flame2,fontWeight:'700',fontSize:15}}>{m.kcal}</Text>
          </View>
        ))}

        {/* Add meal form */}
        <View style={[styles.card,{padding:16,marginTop:8}]}>
          <Text style={styles.sectionTitle}>+ Log Meal</Text>
          <TextInput style={[styles.input,{marginTop:12}]} value={mealName} onChangeText={setMealName} placeholder="Food name e.g. Grilled Chicken Salad" placeholderTextColor={T.text3}/>
          <View style={styles.row}>
            <TextInput style={[styles.input,{flex:1,marginRight:8}]} value={mealCal} onChangeText={setMealCal} placeholder="Calories (kcal)" placeholderTextColor={T.text3} keyboardType="numeric"/>
            <TextInput style={[styles.input,{flex:1}]} value={mealProt} onChangeText={setMealProt} placeholder="Protein (g)" placeholderTextColor={T.text3} keyboardType="numeric"/>
          </View>
          <View style={styles.row}>
            <TextInput style={[styles.input,{flex:1,marginRight:8}]} value={mealCarb} onChangeText={setMealCarb} placeholder="Carbs (g)" placeholderTextColor={T.text3} keyboardType="numeric"/>
            <View style={[styles.input,{flex:1,justifyContent:'center'}]}>
              <Text style={{color:T.text3,fontSize:13}}>{mealType}</Text>
            </View>
          </View>
          {/* Meal type picker */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{marginBottom:12}}>
            {['Breakfast','Lunch','Dinner','Snack'].map(t=>(
              <TouchableOpacity key={t} style={[styles.miniChip,mealType===t&&styles.miniChipActive]} onPress={()=>setMealType(t)}>
                <Text style={[styles.miniChipTxt,mealType===t&&{color:T.flame}]}>{t}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TouchableOpacity onPress={logMeal}>
            <LinearGradient colors={[T.flame,T.flame2]} style={{padding:14,borderRadius:12,alignItems:'center'}}>
              <Text style={{color:'#fff',fontWeight:'700',fontSize:15}}>Log Meal</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ── PROGRESS TAB ──────────────────────────────────────────────────────────────
function ProgressTab({ user }) {
  const calData    = [1850,1920,2100,2050,2200,2080,2150,2104];
  const weightData = [74.5,74.1,73.8,73.5,73.2,72.8,72.4,72.0];
  const weekLabels = ['W1','W2','W3','W4','W5','W6','W7','W8'];

  return (
    <ScrollView style={{flex:1,backgroundColor:T.ink}} contentContainerStyle={{padding:16,paddingBottom:90}}>
      <Text style={styles.greetName}>Progress</Text>
      <Text style={[styles.greetSub,{marginBottom:16}]}>30-day AI analysis</Text>

      {/* Score Hero */}
      <LinearGradient colors={['#15151f','#0d0d18']} style={[styles.card,{alignItems:'center',padding:24}]}>
        <Text style={{color:T.flame,fontSize:56,fontWeight:'900'}}>87</Text>
        <Text style={{color:T.text2,fontSize:13,marginBottom:16}}>Fitness Score — Top 12% of users</Text>
        <View style={{flexDirection:'row',gap:8}}>
          {[
            {label:'⬇ 3.2 kg lost', color:T.mint},
            {label:'🔥 47 workouts', color:T.flame2},
            {label:'❤️ VO₂ 48',      color:T.sky},
          ].map((t,i)=>(
            <View key={i} style={{backgroundColor:t.color+'22',paddingHorizontal:10,paddingVertical:5,borderRadius:20}}>
              <Text style={{color:t.color,fontSize:11,fontWeight:'700'}}>{t.label}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>

      {/* Stat rows */}
      <View style={styles.statGrid}>
        {[
          {label:'Avg Cal Burned', val:'2,104', change:'↑ 8%', up:true},
          {label:'Workout Dur.',   val:'52 min', change:'↑ 6 min', up:true},
          {label:'Consistency',   val:'89%',   change:'↑ 4%', up:true},
          {label:'Resting HR',    val:'64 bpm', change:'↓ 3 bpm', up:false},
        ].map((s,i)=>(
          <View key={i} style={[styles.card,{flex:1,minWidth:'47%',padding:14}]}>
            <Text style={styles.qsLabel}>{s.label}</Text>
            <Text style={[styles.qsVal,{marginTop:4}]}>{s.val}</Text>
            <Text style={{color:s.up?T.mint:T.gold,fontSize:11,marginTop:2}}>{s.change}</Text>
          </View>
        ))}
      </View>

      {/* Charts */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Weekly Calories Burned</Text>
        <Text style={[styles.qsLabel,{marginBottom:12}]}>Last 8 weeks</Text>
        <SimpleLineChart data={calData} color={T.flame} labels={weekLabels}/>
      </View>
      <View style={[styles.card,{marginTop:12}]}>
        <Text style={styles.sectionTitle}>Weight Trend</Text>
        <Text style={[styles.qsLabel,{marginBottom:12}]}>Goal: 68 kg</Text>
        <SimpleLineChart data={weightData} color={T.sky} labels={weekLabels}/>
      </View>

      {/* AI Insights */}
      <Text style={[styles.sectionTitle,{marginTop:16,marginBottom:12}]}>AI Insights</Text>
      {[
        {type:'good',tag:'STRENGTH ↑', text:'Bench press up 8 kg in 4 weeks — you\'re in the top 15% of users your age.'},
        {type:'warn',tag:'RECOVERY',   text:'Sleep consistency dropped 12% this week. Try a fixed 10:30 PM bedtime for better muscle repair.'},
        {type:'good',tag:'CARDIO VO₂', text:'VO₂ max estimated at 48 ml/kg/min — Excellent cardiovascular fitness for your profile.'},
        {type:'warn',tag:'NUTRITION',  text:'Protein intake 18% below target on rest days. Add a Greek yogurt snack to close the gap.'},
      ].map((a,i)=>(
        <View key={i} style={[styles.card,{padding:14,marginBottom:8,borderLeftWidth:3,borderLeftColor:a.type==='good'?T.mint:T.gold}]}>
          <View style={{backgroundColor:(a.type==='good'?T.mint:T.gold)+'22',paddingHorizontal:8,paddingVertical:3,borderRadius:10,alignSelf:'flex-start',marginBottom:6}}>
            <Text style={{color:a.type==='good'?T.mint:T.gold,fontSize:10,fontWeight:'700'}}>{a.tag}</Text>
          </View>
          <Text style={{color:T.text2,fontSize:13,lineHeight:19}}>{a.text}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

// ── AI COACH TAB ──────────────────────────────────────────────────────────────
function AICoachTab({ user }) {
  const [messages, setMessages] = useState([
    { role:'assistant', text:"Hey! I'm your FitForge AI coach. I can build workout plans, analyze your nutrition, optimize your sleep, or just answer fitness questions. What can I help you crush today? 💪" }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);

  const quickChips = [
    {icon:'📋',label:'7-Day Plan',      msg:'Build me a 7-day workout plan'},
    {icon:'🍌',label:'Pre-workout',     msg:'What should I eat before training?'},
    {icon:'😴',label:'Sleep Tips',      msg:'How do I improve sleep for recovery?'},
    {icon:'📊',label:'Analyze Me',      msg:'Analyze my fitness and give me personalized advice'},
    {icon:'⚡',label:'Fat Burn',        msg:'Best exercises for weight loss?'},
  ];

  const getFallback = (msg) => {
    const m=msg.toLowerCase(), nm=user.name.split(' ')[0];
    if (m.includes('workout')||m.includes('plan'))
      return `Here's your personalized 7-day plan, ${nm}! 💪\n\n📅 Mon: Upper Body Strength\n📅 Tue: 5K Run + Core\n📅 Wed: Lower Body\n📅 Thu: Active Recovery\n📅 Fri: Full Body HIIT\n📅 Sat: Back + Biceps\n📅 Sun: Rest & Meal Prep`;
    if (m.includes('sleep'))
      return `Sleep optimization, ${nm}: 😴\n• Aim for 8h\n• Cool room 18-20°C\n• No screens 1hr before bed\n• Magnesium glycinate 400mg\n• 30g casein protein before sleep`;
    if (m.includes('fat')||m.includes('weight'))
      return `Fat loss strategy for ${nm}:\n• TDEE: ~${Math.round(user.weight*38)} kcal\n• Deficit: 300-500 kcal/day\n• HIIT > steady cardio\n• Protein: ${Math.round(user.weight*1.8)}g/day`;
    return `Great question, ${nm}! Based on your ${user.goal} goal, consistency beats perfection. Your ${user.streak||14}-day streak proves you have the discipline. 💪`;
  };

  const send = async (msg) => {
    if (!msg.trim()) return;
    setInput('');
    const userMsg = { role:'user', text:msg };
    setMessages(prev=>[...prev,userMsg]);
    setLoading(true);
    try {
      const history = messages.map(m=>({role:m.role==='assistant'?'assistant':'user',content:m.text}));
      history.push({role:'user',content:msg});
      const r = await fetch('https://api.anthropic.com/v1/messages',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          model:'claude-sonnet-4-20250514',
          max_tokens:600,
          system:`You are FitForge AI, an elite personal fitness coach. User: ${user.name}, ${user.age}yr, ${user.weight}kg, ${user.height}cm, Goal: ${user.goal}, Streak: ${user.streak||14} days. Be motivational, specific, concise (3-5 sentences). Use emojis sparingly.`,
          messages:history
        })
      });
      const data=await r.json();
      const reply=data?.content?.[0]?.text||getFallback(msg);
      setMessages(prev=>[...prev,{role:'assistant',text:reply}]);
    } catch(e) {
      setMessages(prev=>[...prev,{role:'assistant',text:getFallback(msg)}]);
    }
    setLoading(false);
    setTimeout(()=>scrollRef.current?.scrollToEnd(),100);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':'height'} style={{flex:1,backgroundColor:T.ink}}>
      <View style={{padding:16,paddingBottom:0}}>
        <Text style={styles.greetName}>AI Coach 🤖</Text>
        <Text style={styles.greetSub}>Powered by Claude AI</Text>
      </View>
      <ScrollView ref={scrollRef} style={{flex:1,padding:16}} contentContainerStyle={{paddingBottom:8}}>
        {messages.map((m,i)=>(
          <View key={i} style={[styles.bubble,m.role==='user'&&styles.bubbleUser]}>
            <View style={styles.bubbleAvatar}>
              <Text style={{fontSize:16}}>{m.role==='assistant'?'🤖':user.name.split(' ').map(p=>p[0]).join('').substring(0,2)}</Text>
            </View>
            <View style={[styles.bubbleText,m.role==='user'&&{backgroundColor:'rgba(255,77,0,0.15)'}]}>
              <Text style={{color:T.text,fontSize:13,lineHeight:20}}>{m.text}</Text>
            </View>
          </View>
        ))}
        {loading && (
          <View style={styles.bubble}>
            <View style={styles.bubbleAvatar}><Text>🤖</Text></View>
            <View style={styles.bubbleText}><ActivityIndicator size="small" color={T.mint}/></View>
          </View>
        )}
      </ScrollView>
      {/* Quick chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{paddingHorizontal:12,marginBottom:8}}>
        {quickChips.map((c,i)=>(
          <TouchableOpacity key={i} style={styles.qChip} onPress={()=>send(c.msg)}>
            <Text style={styles.qChipTxt}>{c.icon} {c.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      {/* Input bar */}
      <View style={styles.chatInputBar}>
        <TextInput style={styles.chatInput} value={input} onChangeText={setInput}
          placeholder="Ask your AI coach…" placeholderTextColor={T.text3}
          onSubmitEditing={()=>send(input)} returnKeyType="send"/>
        <TouchableOpacity style={styles.sendBtn} onPress={()=>send(input)}>
          <LinearGradient colors={[T.flame,T.flame2]} style={styles.sendBtnGrad}>
            <Text style={{color:'#fff',fontSize:16}}>↑</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

// ── PROFILE TAB ───────────────────────────────────────────────────────────────
function ProfileTab({ user, onLogout }) {
  const bmi    = (user.weight/((user.height/100)**2));
  const bmr    = user.gender==='Male' ? 10*user.weight+6.25*user.height-5*user.age+5 : 10*user.weight+6.25*user.height-5*user.age-161;
  const tdee   = Math.round(bmr*1.55);
  const bmiCat = bmi<18.5?'Underweight':bmi<25?'Normal Weight ✓':bmi<30?'Overweight':'Obese';
  const initials = user.name.split(' ').map(p=>p[0]||'').join('').substring(0,2).toUpperCase();

  return (
    <ScrollView style={{flex:1,backgroundColor:T.ink}} contentContainerStyle={{padding:16,paddingBottom:90}}>
      <Text style={styles.greetName}>Profile</Text>

      {/* Profile hero */}
      <View style={[styles.card,{flexDirection:'row',alignItems:'center',padding:20,marginBottom:16}]}>
        <LinearGradient colors={[T.flame,T.flame2]} style={styles.profileAvatar}>
          <Text style={{color:'#fff',fontWeight:'800',fontSize:20}}>{initials}</Text>
        </LinearGradient>
        <View style={{marginLeft:16}}>
          <Text style={{color:T.text,fontSize:18,fontWeight:'800'}}>{user.name}</Text>
          <Text style={{color:T.flame2,fontSize:13,marginTop:2}}>Goal: {user.goal}</Text>
          <Text style={{color:T.text3,fontSize:12,marginTop:2}}>Member since 2025</Text>
        </View>
      </View>

      {/* BMI Card */}
      <View style={[styles.card,{padding:20,alignItems:'center'}]}>
        <Text style={{color:T.flame,fontSize:48,fontWeight:'900'}}>{bmi.toFixed(1)}</Text>
        <Text style={{color:bmi<25?T.mint:T.gold,fontSize:15,fontWeight:'700',marginBottom:16}}>{bmiCat}</Text>
        {/* BMI scale bar */}
        <View style={{width:'100%',height:8,backgroundColor:T.ink3,borderRadius:4,marginBottom:20,position:'relative'}}>
          <LinearGradient colors={[T.sky,T.mint,T.gold,T.flame]} style={{position:'absolute',inset:0,borderRadius:4,height:8,width:'100%'}}/>
          <View style={{position:'absolute',top:-3,left:`${Math.min(Math.max((bmi-15)/25*100,2),98)}%`,width:14,height:14,backgroundColor:'#fff',borderRadius:7,borderWidth:2,borderColor:T.ink}}/>
        </View>
        {[
          {label:'BMR',          val:`${Math.round(bmr).toLocaleString()} kcal`},
          {label:'TDEE',         val:`${tdee.toLocaleString()} kcal`},
          {label:'Ideal Weight', val:`${Math.round(18.5*(user.height/100)**2)}–${Math.round(25*(user.height/100)**2)} kg`},
          {label:'Est. Body Fat',val: user.gender==='Male'?`${(1.2*bmi+0.23*user.age-16.2).toFixed(1)}%`:`${(1.2*bmi+0.23*user.age-5.4).toFixed(1)}%`},
        ].map((m,i)=>(
          <View key={i} style={{flexDirection:'row',justifyContent:'space-between',width:'100%',paddingVertical:10,borderBottomWidth:i<3?1:0,borderBottomColor:T.border}}>
            <Text style={{color:T.text2,fontSize:13}}>{m.label}</Text>
            <Text style={{color:T.text,fontWeight:'700',fontSize:13}}>{m.val}</Text>
          </View>
        ))}
      </View>

      {/* Stats */}
      <View style={[styles.card,{padding:20,marginTop:12}]}>
        <Text style={[styles.sectionTitle,{marginBottom:12}]}>Your Stats</Text>
        {[
          {label:'Age',          val:`${user.age} years`},
          {label:'Weight',       val:`${user.weight} kg`},
          {label:'Height',       val:`${user.height} cm`},
          {label:'Streak',       val:`🔥 ${user.streak||14} days`},
          {label:'Total Workouts',val:`${user.totalWorkouts||47}`},
          {label:'Backend Status',val:user.id?`✅ ID #${user.id}`:'⚠️ Demo Mode'},
        ].map((m,i)=>(
          <View key={i} style={{flexDirection:'row',justifyContent:'space-between',paddingVertical:10,borderBottomWidth:i<5?1:0,borderBottomColor:T.border}}>
            <Text style={{color:T.text2,fontSize:13}}>{m.label}</Text>
            <Text style={{color:T.text,fontWeight:'700',fontSize:13}}>{m.val}</Text>
          </View>
        ))}
      </View>

      <TouchableOpacity onPress={onLogout} style={{marginTop:20}}>
        <View style={[styles.card,{padding:16,alignItems:'center',borderColor:'rgba(255,77,0,0.3)',borderWidth:1}]}>
          <Text style={{color:T.flame,fontWeight:'700',fontSize:15}}>Reset / Logout</Text>
        </View>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  ROOT APP
// ═══════════════════════════════════════════════════════════════════════════════
export default function App() {
  const [user, setUser]   = useState(null);
  const [tab, setTab]     = useState('home');
  const [loading, setLoading] = useState(true);

  useEffect(()=>{
    AsyncStorage.getItem('fitforge_user').then(v=>{
      if(v) setUser(JSON.parse(v));
      setLoading(false);
    });
  },[]);

  const logout = async () => {
    await AsyncStorage.removeItem('fitforge_user');
    setUser(null); setTab('home');
  };

  const tabs = [
    {key:'home',     icon:'🏠', label:'Home'},
    {key:'workout',  icon:'💪', label:'Workout'},
    {key:'nutrition',icon:'🥗', label:'Nutrition'},
    {key:'progress', icon:'📊', label:'Progress'},
    {key:'ai',       icon:'🤖', label:'AI Coach'},
    {key:'profile',  icon:'👤', label:'Profile'},
  ];

  if (loading) {
    return (
      <View style={{flex:1,backgroundColor:T.ink,alignItems:'center',justifyContent:'center'}}>
        <Text style={{color:T.flame,fontSize:32,fontWeight:'900'}}>⚡ FitForge</Text>
        <ActivityIndicator color={T.flame} style={{marginTop:16}}/>
      </View>
    );
  }

  if (!user) return <OnboardScreen onDone={setUser}/>;

  return (
    <SafeAreaView style={{flex:1,backgroundColor:T.ink}}>
      <StatusBar barStyle="light-content" backgroundColor={T.ink}/>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerLogo}>⚡ FitForge</Text>
        <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
          <View style={styles.streakPill}>
            <Text style={{color:T.flame2,fontSize:12,fontWeight:'700'}}>🔥 {user.streak||14}d</Text>
          </View>
          <TouchableOpacity style={styles.iconBtn}>
            <Text style={{fontSize:16}}>🔔</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Content */}
      <View style={{flex:1}}>
        {tab==='home'      && <HomeTab user={user} onNavigate={setTab}/>}
        {tab==='workout'   && <WorkoutTab user={user}/>}
        {tab==='nutrition' && <NutritionTab user={user}/>}
        {tab==='progress'  && <ProgressTab user={user}/>}
        {tab==='ai'        && <AICoachTab user={user}/>}
        {tab==='profile'   && <ProfileTab user={user} onLogout={logout}/>}
      </View>

      {/* Bottom Nav */}
      <View style={styles.bottomNav}>
        {tabs.map(t=>(
          <TouchableOpacity key={t.key} style={styles.navTab} onPress={()=>setTab(t.key)}>
            <Text style={{fontSize:20,transform:[{scale:tab===t.key?1.15:1}]}}>{t.icon}</Text>
            <Text style={[styles.navLabel,tab===t.key&&{color:T.flame}]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  STYLES
// ═══════════════════════════════════════════════════════════════════════════════
const styles = StyleSheet.create({
  // Header
  header:       {flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,paddingVertical:12,backgroundColor:T.ink,borderBottomWidth:1,borderBottomColor:T.border},
  headerLogo:   {fontSize:20,fontWeight:'900',color:T.flame},
  streakPill:   {backgroundColor:'rgba(255,77,0,0.15)',borderWidth:1,borderColor:'rgba(255,77,0,0.3)',paddingHorizontal:10,paddingVertical:4,borderRadius:20},
  iconBtn:      {width:36,height:36,borderRadius:18,backgroundColor:T.panel,borderWidth:1,borderColor:T.border,alignItems:'center',justifyContent:'center'},

  // Bottom Nav
  bottomNav:    {flexDirection:'row',backgroundColor:T.ink2,borderTopWidth:1,borderTopColor:T.border,paddingVertical:6},
  navTab:       {flex:1,alignItems:'center',gap:2,paddingVertical:4},
  navLabel:     {fontSize:9,color:T.text3,fontWeight:'700',letterSpacing:0.3},

  // Common
  card:         {backgroundColor:T.panel,borderWidth:1,borderColor:T.border,borderRadius:16,marginBottom:12},
  section:      {padding:16,paddingBottom:4},
  sectionHead:  {flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:8,marginBottom:10},
  sectionTitle: {color:T.text,fontSize:16,fontWeight:'800'},
  sectionLink:  {color:T.flame,fontSize:12,fontWeight:'700'},
  row:          {flexDirection:'row',gap:8,marginTop:8},

  // Greeting
  dateText:     {color:T.text3,fontSize:11,letterSpacing:1,textTransform:'uppercase'},
  greetName:    {color:T.text,fontSize:26,fontWeight:'900',marginTop:2},
  greetSub:     {color:T.text2,fontSize:13,marginTop:4},

  // Hero Card
  heroCard:     {margin:16,marginTop:0,padding:16},
  heroGrid:     {flexDirection:'row',alignItems:'center',gap:12},
  heroStatItem: {flexDirection:'row',alignItems:'center',gap:10,marginBottom:12},
  hsiIcon:      {width:36,height:36,borderRadius:10,alignItems:'center',justifyContent:'center'},
  hsiVal:       {color:T.text,fontSize:16,fontWeight:'800'},
  hsiLabel:     {color:T.text3,fontSize:10,marginTop:1},
  ringPct:      {color:T.flame,fontSize:22,fontWeight:'900'},
  ringSub:      {color:T.text3,fontSize:9,letterSpacing:0.5},

  // AI Pill
  aiPill:       {marginHorizontal:16,marginBottom:12,flexDirection:'row',alignItems:'flex-start',gap:10,backgroundColor:'rgba(0,229,176,0.08)',borderWidth:1,borderColor:'rgba(0,229,176,0.2)',borderRadius:14,padding:14},
  aiDot:        {width:8,height:8,borderRadius:4,backgroundColor:T.mint,marginTop:4},
  aiPillTxt:    {flex:1,color:T.text2,fontSize:12,lineHeight:18},

  // Quick Stats
  qsGrid:       {flexDirection:'row',flexWrap:'wrap',gap:10,marginHorizontal:16,marginBottom:12},
  qsCard:       {backgroundColor:T.panel,borderWidth:1,borderColor:T.border,borderRadius:14,padding:14,width:(SW-52)/2},
  qsVal:        {color:T.text,fontSize:22,fontWeight:'900'},
  qsLabel:      {color:T.text3,fontSize:11,marginTop:2},
  qsBarWrap:    {height:3,backgroundColor:T.ink3,borderRadius:2,marginTop:8,overflow:'hidden'},
  qsBar:        {height:3,borderRadius:2},

  // Macros
  macroRow:     {flexDirection:'row',gap:10,marginHorizontal:16,marginBottom:12},
  macroMini:    {flex:1,backgroundColor:T.panel,borderWidth:1,borderColor:T.border,borderRadius:14,padding:12,alignItems:'center'},
  macroVal:     {fontSize:14,fontWeight:'800',marginTop:4},
  macroLabel:   {color:T.text3,fontSize:10,letterSpacing:0.5,marginTop:2},

  // AI Badge
  aiBadge:      {backgroundColor:'rgba(255,77,0,0.15)',borderWidth:1,borderColor:'rgba(255,77,0,0.3)',paddingHorizontal:10,paddingVertical:3,borderRadius:20},
  aiBadgeTxt:   {color:T.flame2,fontSize:11,fontWeight:'700'},

  // Today Workout
  twHeader:     {padding:14,borderRadius:14,marginBottom:4},
  twTitle:      {color:T.text,fontSize:15,fontWeight:'800'},
  twSub:        {color:T.text2,fontSize:12,marginTop:2},
  twEx:         {flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:12,paddingVertical:10,borderRadius:10},
  twCheck:      {width:22,height:22,borderRadius:11,borderWidth:2,borderColor:T.border2,alignItems:'center',justifyContent:'center'},
  twCheckDone:  {backgroundColor:T.mint,borderColor:T.mint},
  twCheckCurrent:{borderColor:T.flame},
  twExName:     {flex:1,color:T.text,fontSize:13,fontWeight:'500'},
  twExMeta:     {color:T.text3,fontSize:11},
  startBtn:     {margin:10,marginTop:4},
  startBtnGrad: {padding:14,borderRadius:12,alignItems:'center'},
  startBtnTxt:  {color:'#fff',fontWeight:'800',fontSize:14,letterSpacing:0.5},

  // Water
  waterBtn:     {flex:1,backgroundColor:'rgba(0,229,176,0.1)',borderWidth:1,borderColor:'rgba(0,229,176,0.25)',borderRadius:10,padding:14,alignItems:'center'},

  // Workout grid
  wgGrid:       {flexDirection:'row',flexWrap:'wrap',gap:10},
  wgCard:       {backgroundColor:T.panel,borderWidth:1,borderColor:T.border,borderRadius:14,overflow:'hidden',width:(SW-42)/2},
  wgThumb:      {height:90,alignItems:'center',justifyContent:'center'},
  tagBadge:     {paddingHorizontal:8,paddingVertical:3,borderRadius:20,alignSelf:'flex-start',marginBottom:6},
  tagBadgeTxt:  {fontSize:9,fontWeight:'700',letterSpacing:0.5},
  wgName:       {color:T.text,fontSize:13,fontWeight:'800',marginBottom:4},
  wgMeta:       {color:T.text3,fontSize:11},

  // Filter chips
  filterChip:       {paddingHorizontal:16,paddingVertical:7,backgroundColor:T.panel,borderWidth:1,borderColor:T.border,borderRadius:20,marginRight:8},
  filterChipActive: {backgroundColor:'rgba(255,77,0,0.15)',borderColor:'rgba(255,77,0,0.4)'},
  filterChipTxt:    {color:T.text3,fontSize:13,fontWeight:'600'},

  // Progress
  statGrid:     {flexDirection:'row',flexWrap:'wrap',gap:10,marginBottom:12},

  // Chat
  bubble:         {flexDirection:'row',gap:10,marginBottom:12},
  bubbleUser:     {flexDirection:'row-reverse'},
  bubbleAvatar:   {width:34,height:34,borderRadius:17,backgroundColor:T.panel,alignItems:'center',justifyContent:'center'},
  bubbleText:     {flex:1,backgroundColor:T.panel,borderRadius:14,padding:12,borderWidth:1,borderColor:T.border},
  qChip:          {backgroundColor:T.panel,borderWidth:1,borderColor:T.border,paddingHorizontal:12,paddingVertical:8,borderRadius:20,marginRight:8},
  qChipTxt:       {color:T.text2,fontSize:12,fontWeight:'600'},
  chatInputBar:   {flexDirection:'row',alignItems:'center',gap:8,padding:12,borderTopWidth:1,borderTopColor:T.border,backgroundColor:T.ink2},
  chatInput:      {flex:1,backgroundColor:T.panel,borderWidth:1,borderColor:T.border,borderRadius:24,paddingHorizontal:16,paddingVertical:10,color:T.text,fontSize:14},
  sendBtn:        {width:40,height:40},
  sendBtnGrad:    {width:40,height:40,borderRadius:20,alignItems:'center',justifyContent:'center'},

  // Profile
  profileAvatar:  {width:60,height:60,borderRadius:30,alignItems:'center',justifyContent:'center'},

  // Onboarding
  onboard:      {flex:1,alignItems:'center',justifyContent:'center',padding:24},
  onboardLogo:  {fontSize:40,fontWeight:'900',color:T.flame,marginBottom:8},
  onboardTag:   {color:T.text2,fontSize:15,textAlign:'center',marginBottom:32,lineHeight:22},
  onboardForm:  {width:'100%',gap:12},
  onboardBtn:   {padding:16,borderRadius:14,alignItems:'center',marginTop:8},
  onboardBtnTxt:{color:'#fff',fontWeight:'800',fontSize:16},
  label:        {color:T.text3,fontSize:11,fontWeight:'600',letterSpacing:0.5,marginBottom:6,textTransform:'uppercase'},
  input:        {backgroundColor:T.panel,borderWidth:1,borderColor:T.border,borderRadius:12,paddingHorizontal:14,paddingVertical:12,color:T.text,fontSize:14},
  inputGroup:   {gap:0},
  chipRow:      {flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:4},
  miniChip:     {paddingHorizontal:12,paddingVertical:6,backgroundColor:T.panel,borderWidth:1,borderColor:T.border,borderRadius:20},
  miniChipActive:{backgroundColor:'rgba(255,77,0,0.15)',borderColor:'rgba(255,77,0,0.4)'},
  miniChipTxt:  {color:T.text3,fontSize:12,fontWeight:'600'},
});
