/*
╔══════════════════════════════════════════════════════════════════╗
║         FITFORGE AI — C++ BACKEND WITH OOPS + SQL               ║
║  Concepts: Encapsulation, Inheritance, Polymorphism, Abstraction ║
║  Database: SQLite3  |  API: cpp-httplib (REST)                  ║
╚══════════════════════════════════════════════════════════════════╝

COMPILE:
  g++ -std=c++17 -o fitforge_server fitforge_backend.cpp \
      -lsqlite3 -lpthread -I./include

  (Put httplib.h in ./include/ from https://github.com/yhirose/cpp-httplib)
*/

// ─── Standard Library ────────────────────────────────────────────
#include <iostream>
#include <string>
#include <vector>
#include <memory>
#include <stdexcept>
#include <sstream>
#include <ctime>
#include <algorithm>
#include <map>
#include <functional>
#include <iomanip>
#include <cmath>

// ─── Third-party ─────────────────────────────────────────────────
#include <sqlite3.h>      // apt: libsqlite3-dev
#include "httplib.h"      // https://github.com/yhirose/cpp-httplib

// ─── Namespace ───────────────────────────────────────────────────
using namespace std;


// ╔══════════════════════════════════════════════════════════════════╗
// ║  SECTION 1: UTILITY HELPERS                                     ║
// ╚══════════════════════════════════════════════════════════════════╝

// Simple JSON builder (no external dependency)
class JsonBuilder {
public:
    static string str(const string& key, const string& val) {
        return "\"" + key + "\":\"" + escapeStr(val) + "\"";
    }
    static string num(const string& key, double val) {
        ostringstream ss;
        ss << "\"" << key << "\":" << val;
        return ss.str();
    }
    static string num(const string& key, int val) {
        return "\"" + key + "\":" + to_string(val);
    }
    static string boolVal(const string& key, bool val) {
        return "\"" + key + "\":" + (val ? "true" : "false");
    }
    static string obj(initializer_list<string> fields) {
        string result = "{";
        bool first = true;
        for (const auto& f : fields) {
            if (!first) result += ",";
            result += f;
            first = false;
        }
        return result + "}";
    }
    static string arr(const vector<string>& items) {
        string result = "[";
        for (size_t i = 0; i < items.size(); i++) {
            if (i > 0) result += ",";
            result += items[i];
        }
        return result + "]";
    }
    static string error(const string& msg) {
        return obj({ str("error", msg) });
    }
    static string success(const string& msg) {
        return obj({ boolVal("success", true), str("message", msg) });
    }
private:
    static string escapeStr(const string& s) {
        string out;
        for (char c : s) {
            if (c == '"') out += "\\\"";
            else if (c == '\\') out += "\\\\";
            else if (c == '\n') out += "\\n";
            else out += c;
        }
        return out;
    }
};

// Simple JSON parser (just extracts string/number fields by key)
class JsonParser {
public:
    static string getString(const string& json, const string& key) {
        string search = "\"" + key + "\":\"";
        auto pos = json.find(search);
        if (pos == string::npos) return "";
        pos += search.size();
        auto end = json.find("\"", pos);
        return json.substr(pos, end - pos);
    }
    static double getDouble(const string& json, const string& key) {
        string search = "\"" + key + "\":";
        auto pos = json.find(search);
        if (pos == string::npos) return 0.0;
        pos += search.size();
        size_t end = pos;
        while (end < json.size() && (isdigit(json[end]) || json[end] == '.' || json[end] == '-'))
            end++;
        if (pos == end) return 0.0;
        try { return stod(json.substr(pos, end - pos)); }
        catch (...) { return 0.0; }
    }
    static int getInt(const string& json, const string& key) {
        return (int)getDouble(json, key);
    }
};

// Get current date as string
string currentDate() {
    time_t t = time(nullptr);
    tm* now = localtime(&t);
    char buf[32];
    strftime(buf, sizeof(buf), "%Y-%m-%d", now);
    return string(buf);
}

string currentTimestamp() {
    time_t t = time(nullptr);
    tm* now = localtime(&t);
    char buf[32];
    strftime(buf, sizeof(buf), "%Y-%m-%d %H:%M:%S", now);
    return string(buf);
}


// ╔══════════════════════════════════════════════════════════════════╗
// ║  SECTION 2: ABSTRACT BASE CLASS — Entity                        ║
// ║  (OOPS: Abstraction + Encapsulation)                            ║
// ╚══════════════════════════════════════════════════════════════════╝

class Entity {
protected:
    int    m_id;
    string m_createdAt;
    string m_updatedAt;

public:
    Entity() : m_id(0), m_createdAt(currentTimestamp()), m_updatedAt(currentTimestamp()) {}
    virtual ~Entity() = default;

    // Getters / Setters — Encapsulation
    int    getId()        const { return m_id; }
    string getCreatedAt() const { return m_createdAt; }
    string getUpdatedAt() const { return m_updatedAt; }
    void   setId(int id)  { m_id = id; }
    void   touchUpdated() { m_updatedAt = currentTimestamp(); }

    // Pure virtual — forces every subclass to implement JSON serialisation
    virtual string toJson()   const = 0;
    virtual string tableName() const = 0;
};


// ╔══════════════════════════════════════════════════════════════════╗
// ║  SECTION 3: USER CLASS                                          ║
// ║  (OOPS: Encapsulation — all data private with getters/setters)  ║
// ╚══════════════════════════════════════════════════════════════════╝

class User : public Entity {
private:
    string m_name;
    int    m_age;
    string m_gender;       // "Male" | "Female" | "Other"
    double m_weight;       // kg
    double m_height;       // cm
    string m_goal;         // "Fat Loss" | "Muscle Gain" | "Endurance"
    int    m_streak;       // consecutive days
    int    m_totalWorkouts;
    double m_bmr;          // Basal Metabolic Rate — computed

    // Private helper: Harris-Benedict BMR formula
    void computeBMR() {
        if (m_gender == "Male")
            m_bmr = 10*m_weight + 6.25*m_height - 5*m_age + 5;
        else
            m_bmr = 10*m_weight + 6.25*m_height - 5*m_age - 161;
    }

public:
    // Constructor
    User(const string& name, int age, const string& gender,
         double weight, double height, const string& goal)
        : m_name(name), m_age(age), m_gender(gender),
          m_weight(weight), m_height(height), m_goal(goal),
          m_streak(0), m_totalWorkouts(0), m_bmr(0.0)
    {
        computeBMR();
    }
    User() : m_age(0), m_weight(0), m_height(0), m_streak(0), m_totalWorkouts(0), m_bmr(0) {}

    // ── Getters ──────────────────────────────────────────────────
    string getName()          const { return m_name; }
    int    getAge()           const { return m_age; }
    string getGender()        const { return m_gender; }
    double getWeight()        const { return m_weight; }
    double getHeight()        const { return m_height; }
    string getGoal()          const { return m_goal; }
    int    getStreak()        const { return m_streak; }
    int    getTotalWorkouts() const { return m_totalWorkouts; }
    double getBMR()           const { return m_bmr; }
    double getTDEE()          const { return m_bmr * 1.55; } // moderate activity

    // ── Setters (with validation) ────────────────────────────────
    void setName(const string& n) {
        if (n.empty()) throw invalid_argument("Name cannot be empty");
        m_name = n; touchUpdated();
    }
    void setWeight(double w) {
        if (w < 20 || w > 300) throw invalid_argument("Weight out of range (20-300 kg)");
        m_weight = w; computeBMR(); touchUpdated();
    }
    void setGoal(const string& g) {
        vector<string> valid = {"Fat Loss","Muscle Gain","Endurance","Maintenance"};
        if (find(valid.begin(), valid.end(), g) == valid.end())
            throw invalid_argument("Invalid goal: " + g);
        m_goal = g; touchUpdated();
    }
    void setStreak(int s) { m_streak = max(0, s); touchUpdated(); }
    void incrementWorkouts() { m_totalWorkouts++; touchUpdated(); }

    // ── Polymorphic interface (inherited from Entity) ────────────
    string toJson() const override {
        ostringstream ss;
        ss << fixed << setprecision(1);
        return JsonBuilder::obj({
            JsonBuilder::num("id",             m_id),
            JsonBuilder::str("name",           m_name),
            JsonBuilder::num("age",            m_age),
            JsonBuilder::str("gender",         m_gender),
            JsonBuilder::num("weight",         m_weight),
            JsonBuilder::num("height",         m_height),
            JsonBuilder::str("goal",           m_goal),
            JsonBuilder::num("streak",         m_streak),
            JsonBuilder::num("totalWorkouts",  m_totalWorkouts),
            JsonBuilder::num("bmr",            (int)m_bmr),
            JsonBuilder::num("tdee",           (int)getTDEE()),
            JsonBuilder::str("createdAt",      m_createdAt),
            JsonBuilder::str("updatedAt",      m_updatedAt)
        });
    }
    string tableName() const override { return "users"; }
};


// ╔══════════════════════════════════════════════════════════════════╗
// ║  SECTION 4: WORKOUT HIERARCHY                                   ║
// ║  (OOPS: Inheritance + Polymorphism)                             ║
// ╚══════════════════════════════════════════════════════════════════╝

// Abstract Workout Base
class WorkoutBase : public Entity {
protected:
    int    m_userId;
    string m_name;
    int    m_durationMin;
    string m_date;
    string m_notes;
    double m_caloriesBurned; // computed by subclass

public:
    WorkoutBase(int userId, const string& name, int durationMin,
                const string& date = "", const string& notes = "")
        : m_userId(userId), m_name(name), m_durationMin(durationMin),
          m_date(date.empty() ? currentDate() : date),
          m_notes(notes), m_caloriesBurned(0.0) {}
    WorkoutBase() : m_userId(0), m_durationMin(0), m_caloriesBurned(0.0) {}

    // Pure virtual — different workout types calculate calories differently
    virtual double calculateCalories(double userWeightKg) = 0;
    virtual string workoutType() const = 0;

    // Getters
    int    getUserId()       const { return m_userId; }
    string getName()         const { return m_name; }
    int    getDuration()     const { return m_durationMin; }
    string getDate()         const { return m_date; }
    string getNotes()        const { return m_notes; }
    double getCalories()     const { return m_caloriesBurned; }

    void setNotes(const string& n) { m_notes = n; }

    string tableName() const override { return "workouts"; }

    // Shared JSON base (subclasses extend this)
    string baseJson() const {
        return JsonBuilder::num("id",           m_id)        + "," +
               JsonBuilder::num("userId",       m_userId)    + "," +
               JsonBuilder::str("type",         workoutType()) + "," +
               JsonBuilder::str("name",         m_name)      + "," +
               JsonBuilder::num("durationMin",  m_durationMin) + "," +
               JsonBuilder::str("date",         m_date)      + "," +
               JsonBuilder::str("notes",        m_notes)     + "," +
               JsonBuilder::num("caloriesBurned",(int)m_caloriesBurned);
    }
};

// ── Strength Workout ──────────────────────────────────────────────
class StrengthWorkout : public WorkoutBase {
private:
    int m_sets;
    int m_repsPerSet;
    double m_weightKg; // average weight used

public:
    StrengthWorkout(int userId, const string& name, int durationMin,
                    int sets, int reps, double weight,
                    const string& date = "", const string& notes = "")
        : WorkoutBase(userId, name, durationMin, date, notes),
          m_sets(sets), m_repsPerSet(reps), m_weightKg(weight) {}
    StrengthWorkout() : m_sets(0), m_repsPerSet(0), m_weightKg(0) {}

    // MET-based calorie formula for strength training
    double calculateCalories(double userWeightKg) override {
        double MET = 3.5 + (m_weightKg / userWeightKg) * 2.0;
        MET = min(MET, 8.0);
        m_caloriesBurned = MET * userWeightKg * (m_durationMin / 60.0);
        return m_caloriesBurned;
    }

    string workoutType() const override { return "Strength"; }

    // Volume = total reps × weight
    double getVolume() const { return m_sets * m_repsPerSet * m_weightKg; }

    int    getSets()       const { return m_sets; }
    int    getReps()       const { return m_repsPerSet; }
    double getWeightUsed() const { return m_weightKg; }

    string toJson() const override {
        return "{" + baseJson() + "," +
               JsonBuilder::num("sets",       m_sets)       + "," +
               JsonBuilder::num("repsPerSet", m_repsPerSet) + "," +
               JsonBuilder::num("weightKg",   m_weightKg)   + "," +
               JsonBuilder::num("volume",     (int)getVolume()) +
               "}";
    }
};

// ── Cardio Workout ────────────────────────────────────────────────
class CardioWorkout : public WorkoutBase {
private:
    double m_distanceKm;
    double m_avgSpeedKmh;
    int    m_avgBPM;     // heart rate

public:
    CardioWorkout(int userId, const string& name, int durationMin,
                  double distKm, double speed, int bpm = 0,
                  const string& date = "", const string& notes = "")
        : WorkoutBase(userId, name, durationMin, date, notes),
          m_distanceKm(distKm), m_avgSpeedKmh(speed), m_avgBPM(bpm) {}
    CardioWorkout() : m_distanceKm(0), m_avgSpeedKmh(0), m_avgBPM(0) {}

    // MET based on speed
    double calculateCalories(double userWeightKg) override {
        double MET;
        if (m_avgSpeedKmh < 8.0)  MET = 6.0;       // walking fast
        else if (m_avgSpeedKmh < 11.0) MET = 8.5;  // jogging
        else if (m_avgSpeedKmh < 14.0) MET = 10.0; // running
        else MET = 12.0;                             // fast running
        m_caloriesBurned = MET * userWeightKg * (m_durationMin / 60.0);
        return m_caloriesBurned;
    }

    string workoutType() const override { return "Cardio"; }

    double getPace() const {
        return (m_avgSpeedKmh > 0) ? (60.0 / m_avgSpeedKmh) : 0;
    }

    string toJson() const override {
        return "{" + baseJson() + "," +
               JsonBuilder::num("distanceKm",  m_distanceKm)  + "," +
               JsonBuilder::num("avgSpeedKmh", m_avgSpeedKmh) + "," +
               JsonBuilder::num("avgBPM",      m_avgBPM)      + "," +
               JsonBuilder::num("paceMinKm",   getPace())     +
               "}";
    }
};

// ── HIIT Workout ──────────────────────────────────────────────────
class HIITWorkout : public WorkoutBase {
private:
    int m_rounds;
    int m_workSec;   // work interval seconds
    int m_restSec;   // rest interval seconds
    int m_intensity; // 1-10

public:
    HIITWorkout(int userId, const string& name, int rounds,
                int workSec, int restSec, int intensity = 8,
                const string& date = "", const string& notes = "")
        : WorkoutBase(userId, name, (rounds*(workSec+restSec))/60, date, notes),
          m_rounds(rounds), m_workSec(workSec), m_restSec(restSec),
          m_intensity(intensity) {}
    HIITWorkout() : m_rounds(0), m_workSec(0), m_restSec(0), m_intensity(8) {}

    // HIIT burns more — afterburn (EPOC) adds ~15%
    double calculateCalories(double userWeightKg) override {
        double MET = 8.0 + (m_intensity * 0.6); // 8.0–14.0
        double active = (m_workSec / double(m_workSec + m_restSec));
        m_caloriesBurned = MET * userWeightKg * (m_durationMin / 60.0) * active * 1.15;
        return m_caloriesBurned;
    }

    string workoutType() const override { return "HIIT"; }

    int getWorkToRest() const {
        return (m_restSec > 0) ? m_workSec / m_restSec : 0;
    }

    string toJson() const override {
        return "{" + baseJson() + "," +
               JsonBuilder::num("rounds",    m_rounds)   + "," +
               JsonBuilder::num("workSec",   m_workSec)  + "," +
               JsonBuilder::num("restSec",   m_restSec)  + "," +
               JsonBuilder::num("intensity", m_intensity) +
               "}";
    }
};


// ╔══════════════════════════════════════════════════════════════════╗
// ║  SECTION 5: NUTRITION LOG                                       ║
// ╚══════════════════════════════════════════════════════════════════╝

class NutritionLog : public Entity {
private:
    int    m_userId;
    string m_mealName;
    string m_mealType;   // Breakfast | Lunch | Dinner | Snack
    int    m_calories;
    double m_proteinG;
    double m_carbsG;
    double m_fatG;
    string m_date;

    // Computed macros
    void validate() {
        if (m_calories < 0 || m_calories > 5000)
            throw invalid_argument("Calories out of range (0-5000)");
        if (m_proteinG < 0 || m_carbsG < 0 || m_fatG < 0)
            throw invalid_argument("Macros cannot be negative");
    }

public:
    NutritionLog(int userId, const string& meal, const string& type,
                 int cals, double protein, double carbs, double fat,
                 const string& date = "")
        : m_userId(userId), m_mealName(meal), m_mealType(type),
          m_calories(cals), m_proteinG(protein), m_carbsG(carbs), m_fatG(fat),
          m_date(date.empty() ? currentDate() : date)
    {
        validate();
    }
    NutritionLog() : m_userId(0), m_calories(0), m_proteinG(0), m_carbsG(0), m_fatG(0) {}

    // Getters
    int    getUserId()    const { return m_userId; }
    string getMealName()  const { return m_mealName; }
    string getMealType()  const { return m_mealType; }
    int    getCalories()  const { return m_calories; }
    double getProtein()   const { return m_proteinG; }
    double getCarbs()     const { return m_carbsG; }
    double getFat()       const { return m_fatG; }
    string getDate()      const { return m_date; }

    // Macro %
    double proteinPct() const {
        int tot = (int)(m_proteinG*4 + m_carbsG*4 + m_fatG*9);
        return tot > 0 ? (m_proteinG*4 / tot * 100) : 0;
    }

    string tableName() const override { return "nutrition_logs"; }

    string toJson() const override {
        return JsonBuilder::obj({
            JsonBuilder::num("id",          m_id),
            JsonBuilder::num("userId",      m_userId),
            JsonBuilder::str("mealName",    m_mealName),
            JsonBuilder::str("mealType",    m_mealType),
            JsonBuilder::num("calories",    m_calories),
            JsonBuilder::num("proteinG",    m_proteinG),
            JsonBuilder::num("carbsG",      m_carbsG),
            JsonBuilder::num("fatG",        m_fatG),
            JsonBuilder::str("date",        m_date),
            JsonBuilder::num("proteinPct",  (int)proteinPct()),
            JsonBuilder::str("createdAt",   m_createdAt)
        });
    }
};


// ╔══════════════════════════════════════════════════════════════════╗
// ║  SECTION 6: PROGRESS ENTRY                                      ║
// ╚══════════════════════════════════════════════════════════════════╝

class ProgressEntry : public Entity {
private:
    int    m_userId;
    string m_date;
    double m_weightKg;
    double m_bodyFatPct;
    int    m_sleepHours;
    int    m_waterMl;
    int    m_moodScore;    // 1-10
    int    m_energyScore;  // 1-10
    int    m_steps;

public:
    ProgressEntry(int userId, const string& date, double weight,
                  double bodyFat = 0, int sleep = 0, int water = 0,
                  int mood = 5, int energy = 5, int steps = 0)
        : m_userId(userId), m_date(date.empty() ? currentDate() : date),
          m_weightKg(weight), m_bodyFatPct(bodyFat),
          m_sleepHours(sleep), m_waterMl(water),
          m_moodScore(mood), m_energyScore(energy), m_steps(steps) {}
    ProgressEntry() : m_userId(0), m_weightKg(0), m_bodyFatPct(0),
                      m_sleepHours(0), m_waterMl(0), m_moodScore(5),
                      m_energyScore(5), m_steps(0) {}

    // Getters
    int    getUserId()    const { return m_userId; }
    string getDate()      const { return m_date; }
    double getWeight()    const { return m_weightKg; }
    double getBodyFat()   const { return m_bodyFatPct; }
    int    getSleep()     const { return m_sleepHours; }
    int    getWater()     const { return m_waterMl; }
    int    getMood()      const { return m_moodScore; }
    int    getEnergy()    const { return m_energyScore; }
    int    getSteps()     const { return m_steps; }

    string tableName() const override { return "progress_entries"; }

    string toJson() const override {
        return JsonBuilder::obj({
            JsonBuilder::num("id",          m_id),
            JsonBuilder::num("userId",      m_userId),
            JsonBuilder::str("date",        m_date),
            JsonBuilder::num("weightKg",    m_weightKg),
            JsonBuilder::num("bodyFatPct",  m_bodyFatPct),
            JsonBuilder::num("sleepHours",  m_sleepHours),
            JsonBuilder::num("waterMl",     m_waterMl),
            JsonBuilder::num("moodScore",   m_moodScore),
            JsonBuilder::num("energyScore", m_energyScore),
            JsonBuilder::num("steps",       m_steps),
            JsonBuilder::str("createdAt",   m_createdAt)
        });
    }
};


// ╔══════════════════════════════════════════════════════════════════╗
// ║  SECTION 7: DATABASE MANAGER (Singleton Pattern)                ║
// ║  (OOPS: Single instance, RAII, encapsulated SQL)                ║
// ╚══════════════════════════════════════════════════════════════════╝

class DatabaseManager {
private:
    sqlite3* m_db;
    string   m_dbPath;
    bool     m_isOpen;

    // Private constructor — Singleton
    DatabaseManager() : m_db(nullptr), m_isOpen(false) {}

    // ── Internal exec helper ────────────────────────────────────
    bool execSQL(const string& sql) {
        char* errMsg = nullptr;
        int rc = sqlite3_exec(m_db, sql.c_str(), nullptr, nullptr, &errMsg);
        if (rc != SQLITE_OK) {
            cerr << "[DB ERROR] " << (errMsg ? errMsg : "unknown") << "\n";
            cerr << "[SQL] " << sql.substr(0, 200) << "\n";
            sqlite3_free(errMsg);
            return false;
        }
        return true;
    }

public:
    // ── Singleton accessor ───────────────────────────────────────
    static DatabaseManager& getInstance() {
        static DatabaseManager instance;
        return instance;
    }

    // Delete copy/move — Singleton
    DatabaseManager(const DatabaseManager&) = delete;
    DatabaseManager& operator=(const DatabaseManager&) = delete;

    // ── RAII Destructor ──────────────────────────────────────────
    ~DatabaseManager() {
        if (m_db && m_isOpen) {
            sqlite3_close(m_db);
            m_isOpen = false;
        }
    }

    // ── Open / Init DB ───────────────────────────────────────────
    bool open(const string& dbPath = "fitforge.db") {
        m_dbPath = dbPath;
        int rc = sqlite3_open(m_dbPath.c_str(), &m_db);
        if (rc != SQLITE_OK) {
            cerr << "[DB] Cannot open: " << sqlite3_errmsg(m_db) << "\n";
            return false;
        }
        m_isOpen = true;
        execSQL("PRAGMA journal_mode=WAL;");  // better concurrency
        execSQL("PRAGMA foreign_keys=ON;");
        createTables();
        cout << "[DB] Opened: " << m_dbPath << "\n";
        return true;
    }

    // ── Create All Tables ────────────────────────────────────────
    void createTables() {
        // Users
        execSQL(R"(
            CREATE TABLE IF NOT EXISTS users (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                name            TEXT    NOT NULL,
                age             INTEGER NOT NULL,
                gender          TEXT    NOT NULL,
                weight          REAL    NOT NULL,
                height          REAL    NOT NULL,
                goal            TEXT    NOT NULL,
                streak          INTEGER DEFAULT 0,
                total_workouts  INTEGER DEFAULT 0,
                bmr             REAL    DEFAULT 0,
                created_at      TEXT    NOT NULL,
                updated_at      TEXT    NOT NULL
            );
        )");

        // Workouts
        execSQL(R"(
            CREATE TABLE IF NOT EXISTS workouts (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id         INTEGER NOT NULL REFERENCES users(id),
                type            TEXT    NOT NULL,
                name            TEXT    NOT NULL,
                duration_min    INTEGER NOT NULL,
                calories_burned REAL    DEFAULT 0,
                date            TEXT    NOT NULL,
                notes           TEXT,
                extra_json      TEXT,   -- stores type-specific fields as JSON
                created_at      TEXT    NOT NULL
            );
        )");

        // Nutrition
        execSQL(R"(
            CREATE TABLE IF NOT EXISTS nutrition_logs (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id     INTEGER NOT NULL REFERENCES users(id),
                meal_name   TEXT    NOT NULL,
                meal_type   TEXT    NOT NULL,
                calories    INTEGER NOT NULL,
                protein_g   REAL    DEFAULT 0,
                carbs_g     REAL    DEFAULT 0,
                fat_g       REAL    DEFAULT 0,
                date        TEXT    NOT NULL,
                created_at  TEXT    NOT NULL
            );
        )");

        // Progress
        execSQL(R"(
            CREATE TABLE IF NOT EXISTS progress_entries (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id       INTEGER NOT NULL REFERENCES users(id),
                date          TEXT    NOT NULL,
                weight_kg     REAL    DEFAULT 0,
                body_fat_pct  REAL    DEFAULT 0,
                sleep_hours   INTEGER DEFAULT 0,
                water_ml      INTEGER DEFAULT 0,
                mood_score    INTEGER DEFAULT 5,
                energy_score  INTEGER DEFAULT 5,
                steps         INTEGER DEFAULT 0,
                created_at    TEXT    NOT NULL,
                UNIQUE(user_id, date)
            );
        )");

        cout << "[DB] Tables ready.\n";
    }

    // ── CRUD: Users ──────────────────────────────────────────────
    int insertUser(User& u) {
        string sql = "INSERT INTO users (name,age,gender,weight,height,goal,"
                     "streak,total_workouts,bmr,created_at,updated_at) VALUES ("
                     "'" + u.getName() + "'," +
                     to_string(u.getAge()) + ","
                     "'" + u.getGender() + "'," +
                     to_string(u.getWeight()) + "," +
                     to_string(u.getHeight()) + ","
                     "'" + u.getGoal() + "'," +
                     to_string(u.getStreak()) + "," +
                     to_string(u.getTotalWorkouts()) + "," +
                     to_string(u.getBMR()) + ","
                     "'" + currentTimestamp() + "'," +
                     "'" + currentTimestamp() + "');";
        if (!execSQL(sql)) return -1;
        return (int)sqlite3_last_insert_rowid(m_db);
    }

    User getUserById(int id) {
        string sql = "SELECT * FROM users WHERE id=" + to_string(id) + ";";
        User result;
        sqlite3_stmt* stmt;
        if (sqlite3_prepare_v2(m_db, sql.c_str(), -1, &stmt, nullptr) == SQLITE_OK) {
            if (sqlite3_step(stmt) == SQLITE_ROW) {
                result = User(
                    (const char*)sqlite3_column_text(stmt, 1),  // name
                    sqlite3_column_int(stmt, 2),                 // age
                    (const char*)sqlite3_column_text(stmt, 3),  // gender
                    sqlite3_column_double(stmt, 4),              // weight
                    sqlite3_column_double(stmt, 5),              // height
                    (const char*)sqlite3_column_text(stmt, 6)   // goal
                );
                result.setId(sqlite3_column_int(stmt, 0));
                result.setStreak(sqlite3_column_int(stmt, 7));
            }
        }
        sqlite3_finalize(stmt);
        return result;
    }

    bool updateUserWeight(int userId, double newWeight) {
        string sql = "UPDATE users SET weight=" + to_string(newWeight) +
                     ",updated_at='" + currentTimestamp() + "' WHERE id=" +
                     to_string(userId) + ";";
        return execSQL(sql);
    }

    bool updateUserStreak(int userId, int streak) {
        string sql = "UPDATE users SET streak=" + to_string(streak) +
                     ",updated_at='" + currentTimestamp() + "' WHERE id=" +
                     to_string(userId) + ";";
        return execSQL(sql);
    }

    vector<User> getAllUsers() {
        vector<User> users;
        string sql = "SELECT * FROM users ORDER BY id;";
        sqlite3_stmt* stmt;
        if (sqlite3_prepare_v2(m_db, sql.c_str(), -1, &stmt, nullptr) == SQLITE_OK) {
            while (sqlite3_step(stmt) == SQLITE_ROW) {
                User u(
                    (const char*)sqlite3_column_text(stmt, 1),
                    sqlite3_column_int(stmt, 2),
                    (const char*)sqlite3_column_text(stmt, 3),
                    sqlite3_column_double(stmt, 4),
                    sqlite3_column_double(stmt, 5),
                    (const char*)sqlite3_column_text(stmt, 6)
                );
                u.setId(sqlite3_column_int(stmt, 0));
                u.setStreak(sqlite3_column_int(stmt, 7));
                users.push_back(u);
            }
        }
        sqlite3_finalize(stmt);
        return users;
    }

    // ── CRUD: Workouts ───────────────────────────────────────────
    int insertWorkout(const WorkoutBase& w) {
        string sql = "INSERT INTO workouts (user_id,type,name,duration_min,"
                     "calories_burned,date,notes,extra_json,created_at) VALUES (" +
                     to_string(w.getUserId()) + ","
                     "'" + w.workoutType() + "',"
                     "'" + w.getName() + "'," +
                     to_string(w.getDuration()) + "," +
                     to_string(w.getCalories()) + ","
                     "'" + w.getDate() + "',"
                     "'" + w.getNotes() + "',"
                     "'" + w.toJson() + "',"
                     "'" + currentTimestamp() + "');";
        if (!execSQL(sql)) return -1;
        return (int)sqlite3_last_insert_rowid(m_db);
    }

    vector<string> getWorkoutsByUser(int userId, int limit = 20) {
        vector<string> results;
        string sql = "SELECT extra_json FROM workouts WHERE user_id=" +
                     to_string(userId) + " ORDER BY date DESC LIMIT " +
                     to_string(limit) + ";";
        sqlite3_stmt* stmt;
        if (sqlite3_prepare_v2(m_db, sql.c_str(), -1, &stmt, nullptr) == SQLITE_OK) {
            while (sqlite3_step(stmt) == SQLITE_ROW)
                results.emplace_back((const char*)sqlite3_column_text(stmt, 0));
        }
        sqlite3_finalize(stmt);
        return results;
    }

    // ── CRUD: Nutrition ──────────────────────────────────────────
    int insertNutrition(const NutritionLog& n) {
        string sql = "INSERT INTO nutrition_logs (user_id,meal_name,meal_type,"
                     "calories,protein_g,carbs_g,fat_g,date,created_at) VALUES (" +
                     to_string(n.getUserId()) + ","
                     "'" + n.getMealName() + "',"
                     "'" + n.getMealType() + "'," +
                     to_string(n.getCalories()) + "," +
                     to_string(n.getProtein()) + "," +
                     to_string(n.getCarbs()) + "," +
                     to_string(n.getFat()) + ","
                     "'" + n.getDate() + "',"
                     "'" + currentTimestamp() + "');";
        if (!execSQL(sql)) return -1;
        return (int)sqlite3_last_insert_rowid(m_db);
    }

    // Daily nutrition summary
    string getDailyNutrition(int userId, const string& date) {
        string sql = "SELECT SUM(calories),SUM(protein_g),SUM(carbs_g),SUM(fat_g),"
                     "COUNT(*) FROM nutrition_logs WHERE user_id=" + to_string(userId) +
                     " AND date='" + date + "';";
        string result;
        sqlite3_stmt* stmt;
        if (sqlite3_prepare_v2(m_db, sql.c_str(), -1, &stmt, nullptr) == SQLITE_OK) {
            if (sqlite3_step(stmt) == SQLITE_ROW) {
                result = JsonBuilder::obj({
                    JsonBuilder::num("totalCalories", sqlite3_column_int(stmt, 0)),
                    JsonBuilder::num("totalProtein",  sqlite3_column_double(stmt, 1)),
                    JsonBuilder::num("totalCarbs",    sqlite3_column_double(stmt, 2)),
                    JsonBuilder::num("totalFat",      sqlite3_column_double(stmt, 3)),
                    JsonBuilder::num("mealCount",     sqlite3_column_int(stmt, 4)),
                    JsonBuilder::str("date",          date)
                });
            }
        }
        sqlite3_finalize(stmt);
        return result.empty() ? "{}" : result;
    }

    // ── CRUD: Progress ───────────────────────────────────────────
    int upsertProgress(const ProgressEntry& p) {
        string sql = "INSERT OR REPLACE INTO progress_entries "
                     "(user_id,date,weight_kg,body_fat_pct,sleep_hours,"
                     "water_ml,mood_score,energy_score,steps,created_at) VALUES (" +
                     to_string(p.getUserId()) + ","
                     "'" + p.getDate() + "'," +
                     to_string(p.getWeight()) + "," +
                     to_string(p.getBodyFat()) + "," +
                     to_string(p.getSleep()) + "," +
                     to_string(p.getWater()) + "," +
                     to_string(p.getMood()) + "," +
                     to_string(p.getEnergy()) + "," +
                     to_string(p.getSteps()) + ","
                     "'" + currentTimestamp() + "');";
        if (!execSQL(sql)) return -1;
        return (int)sqlite3_last_insert_rowid(m_db);
    }

    vector<string> getProgressHistory(int userId, int days = 30) {
        vector<string> results;
        string sql = "SELECT date,weight_kg,body_fat_pct,sleep_hours,"
                     "water_ml,mood_score,energy_score,steps FROM progress_entries "
                     "WHERE user_id=" + to_string(userId) +
                     " ORDER BY date DESC LIMIT " + to_string(days) + ";";
        sqlite3_stmt* stmt;
        if (sqlite3_prepare_v2(m_db, sql.c_str(), -1, &stmt, nullptr) == SQLITE_OK) {
            while (sqlite3_step(stmt) == SQLITE_ROW) {
                string entry = JsonBuilder::obj({
                    JsonBuilder::str("date",        (const char*)sqlite3_column_text(stmt, 0)),
                    JsonBuilder::num("weightKg",    sqlite3_column_double(stmt, 1)),
                    JsonBuilder::num("bodyFatPct",  sqlite3_column_double(stmt, 2)),
                    JsonBuilder::num("sleepHours",  sqlite3_column_int(stmt, 3)),
                    JsonBuilder::num("waterMl",     sqlite3_column_int(stmt, 4)),
                    JsonBuilder::num("moodScore",   sqlite3_column_int(stmt, 5)),
                    JsonBuilder::num("energyScore", sqlite3_column_int(stmt, 6)),
                    JsonBuilder::num("steps",       sqlite3_column_int(stmt, 7))
                });
                results.push_back(entry);
            }
        }
        sqlite3_finalize(stmt);
        return results;
    }

    // ── Analytics ────────────────────────────────────────────────
    string getUserStats(int userId) {
        // Workouts this week
        string sqlW = "SELECT COUNT(*),COALESCE(SUM(calories_burned),0) FROM workouts "
                      "WHERE user_id=" + to_string(userId) +
                      " AND date >= date('now','-7 days');";
        int weeklyWorkouts = 0; double weeklyCalories = 0;
        sqlite3_stmt* stmt;
        if (sqlite3_prepare_v2(m_db, sqlW.c_str(), -1, &stmt, nullptr) == SQLITE_OK) {
            if (sqlite3_step(stmt) == SQLITE_ROW) {
                weeklyWorkouts = sqlite3_column_int(stmt, 0);
                weeklyCalories = sqlite3_column_double(stmt, 1);
            }
        }
        sqlite3_finalize(stmt);

        // Avg sleep this week
        string sqlS = "SELECT COALESCE(AVG(sleep_hours),0) FROM progress_entries "
                      "WHERE user_id=" + to_string(userId) +
                      " AND date >= date('now','-7 days');";
        double avgSleep = 0;
        if (sqlite3_prepare_v2(m_db, sqlS.c_str(), -1, &stmt, nullptr) == SQLITE_OK) {
            if (sqlite3_step(stmt) == SQLITE_ROW)
                avgSleep = sqlite3_column_double(stmt, 0);
        }
        sqlite3_finalize(stmt);

        return JsonBuilder::obj({
            JsonBuilder::num("weeklyWorkouts", weeklyWorkouts),
            JsonBuilder::num("weeklyCaloriesBurned", (int)weeklyCalories),
            JsonBuilder::num("avgSleepHours", avgSleep)
        });
    }

    bool isOpen() const { return m_isOpen; }
};


// ╔══════════════════════════════════════════════════════════════════╗
// ║  SECTION 8: WORKOUT FACTORY                                     ║
// ║  (OOPS: Factory Pattern — creates correct subclass from JSON)   ║
// ╚══════════════════════════════════════════════════════════════════╝

class WorkoutFactory {
public:
    static shared_ptr<WorkoutBase> create(const string& type, const string& json,
                                          int userId, double userWeightKg) {
        string name  = JsonParser::getString(json, "name");
        int    dur   = JsonParser::getInt(json, "durationMin");
        string date  = JsonParser::getString(json, "date");
        string notes = JsonParser::getString(json, "notes");

        shared_ptr<WorkoutBase> workout;

        if (type == "Strength") {
            auto w = make_shared<StrengthWorkout>(
                userId, name, dur,
                JsonParser::getInt(json, "sets"),
                JsonParser::getInt(json, "repsPerSet"),
                JsonParser::getDouble(json, "weightKg"),
                date, notes
            );
            w->calculateCalories(userWeightKg);
            workout = w;
        }
        else if (type == "Cardio") {
            auto w = make_shared<CardioWorkout>(
                userId, name, dur,
                JsonParser::getDouble(json, "distanceKm"),
                JsonParser::getDouble(json, "avgSpeedKmh"),
                JsonParser::getInt(json, "avgBPM"),
                date, notes
            );
            w->calculateCalories(userWeightKg);
            workout = w;
        }
        else if (type == "HIIT") {
            auto w = make_shared<HIITWorkout>(
                userId, name,
                JsonParser::getInt(json, "rounds"),
                JsonParser::getInt(json, "workSec"),
                JsonParser::getInt(json, "restSec"),
                JsonParser::getInt(json, "intensity"),
                date, notes
            );
            w->calculateCalories(userWeightKg);
            workout = w;
        }
        else {
            throw invalid_argument("Unknown workout type: " + type);
        }

        return workout;
    }
};


// ╔══════════════════════════════════════════════════════════════════╗
// ║  SECTION 9: REST API SERVER                                     ║
// ║  (OOPS: Encapsulated route registration, CORS, JSON responses)  ║
// ╚══════════════════════════════════════════════════════════════════╝

class FitForgeAPIServer {
private:
    httplib::Server m_srv;
    DatabaseManager& m_db;
    int m_port;

    // ── CORS headers ─────────────────────────────────────────────
    void addCORS(httplib::Response& res) {
        res.set_header("Access-Control-Allow-Origin",  "*");
        res.set_header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
        res.set_header("Access-Control-Allow-Headers", "Content-Type,Authorization");
    }

    void json(httplib::Response& res, const string& body, int status = 200) {
        addCORS(res);
        res.set_content(body, "application/json");
        res.status = status;
    }

    // ── Route: health check ──────────────────────────────────────
    void setupHealthRoute() {
        m_srv.Get("/health", [this](const httplib::Request&, httplib::Response& res) {
            json(res, JsonBuilder::obj({
                JsonBuilder::boolVal("ok", true),
                JsonBuilder::str("version", "1.0.0"),
                JsonBuilder::str("name", "FitForge Backend"),
                JsonBuilder::str("timestamp", currentTimestamp())
            }));
        });
    }

    // ── Routes: Users ────────────────────────────────────────────
    void setupUserRoutes() {
        // GET /api/users — list all
        m_srv.Get("/api/users", [this](const httplib::Request&, httplib::Response& res) {
            auto users = m_db.getAllUsers();
            vector<string> arr;
            for (const auto& u : users) arr.push_back(u.toJson());
            json(res, JsonBuilder::arr(arr));
        });

        // POST /api/users — create user
        m_srv.Post("/api/users", [this](const httplib::Request& req, httplib::Response& res) {
            try {
                const string& body = req.body;
                User u(
                    JsonParser::getString(body, "name"),
                    JsonParser::getInt(body, "age"),
                    JsonParser::getString(body, "gender"),
                    JsonParser::getDouble(body, "weight"),
                    JsonParser::getDouble(body, "height"),
                    JsonParser::getString(body, "goal")
                );
                int id = m_db.insertUser(u);
                if (id < 0) throw runtime_error("DB insert failed");
                u.setId(id);
                json(res, u.toJson(), 201);
            } catch (const exception& e) {
                json(res, JsonBuilder::error(e.what()), 400);
            }
        });

        // GET /api/users/:id
        m_srv.Get(R"(/api/users/(\d+))", [this](const httplib::Request& req, httplib::Response& res) {
            int id = stoi(req.matches[1]);
            User u = m_db.getUserById(id);
            if (u.getId() == 0)
                json(res, JsonBuilder::error("User not found"), 404);
            else
                json(res, u.toJson());
        });

        // GET /api/users/:id/stats
        m_srv.Get(R"(/api/users/(\d+)/stats)", [this](const httplib::Request& req, httplib::Response& res) {
            int id = stoi(req.matches[1]);
            json(res, m_db.getUserStats(id));
        });

        // PUT /api/users/:id/weight
        m_srv.Put(R"(/api/users/(\d+)/weight)", [this](const httplib::Request& req, httplib::Response& res) {
            int id = stoi(req.matches[1]);
            double w = JsonParser::getDouble(req.body, "weight");
            if (m_db.updateUserWeight(id, w))
                json(res, JsonBuilder::success("Weight updated"));
            else
                json(res, JsonBuilder::error("Update failed"), 500);
        });

        // PUT /api/users/:id/streak
        m_srv.Put(R"(/api/users/(\d+)/streak)", [this](const httplib::Request& req, httplib::Response& res) {
            int id     = stoi(req.matches[1]);
            int streak = JsonParser::getInt(req.body, "streak");
            if (m_db.updateUserStreak(id, streak))
                json(res, JsonBuilder::success("Streak updated"));
            else
                json(res, JsonBuilder::error("Update failed"), 500);
        });
    }

    // ── Routes: Workouts ─────────────────────────────────────────
    void setupWorkoutRoutes() {
        // POST /api/workouts — log workout
        m_srv.Post("/api/workouts", [this](const httplib::Request& req, httplib::Response& res) {
            try {
                const string& body = req.body;
                int userId = JsonParser::getInt(body, "userId");
                string type = JsonParser::getString(body, "type");

                User u = m_db.getUserById(userId);
                if (u.getId() == 0) throw runtime_error("User not found");

                auto workout = WorkoutFactory::create(type, body, userId, u.getWeight());
                int id = m_db.insertWorkout(*workout);
                if (id < 0) throw runtime_error("DB insert failed");

                json(res, workout->toJson(), 201);
            } catch (const exception& e) {
                json(res, JsonBuilder::error(e.what()), 400);
            }
        });

        // GET /api/workouts/user/:userId
        m_srv.Get(R"(/api/workouts/user/(\d+))", [this](const httplib::Request& req, httplib::Response& res) {
            int userId = stoi(req.matches[1]);
            int limit  = 20;
            if (req.has_param("limit")) limit = stoi(req.get_param_value("limit"));
            auto workouts = m_db.getWorkoutsByUser(userId, limit);
            json(res, JsonBuilder::arr(workouts));
        });
    }

    // ── Routes: Nutrition ────────────────────────────────────────
    void setupNutritionRoutes() {
        // POST /api/nutrition
        m_srv.Post("/api/nutrition", [this](const httplib::Request& req, httplib::Response& res) {
            try {
                const string& body = req.body;
                NutritionLog n(
                    JsonParser::getInt(body, "userId"),
                    JsonParser::getString(body, "mealName"),
                    JsonParser::getString(body, "mealType"),
                    JsonParser::getInt(body, "calories"),
                    JsonParser::getDouble(body, "proteinG"),
                    JsonParser::getDouble(body, "carbsG"),
                    JsonParser::getDouble(body, "fatG"),
                    JsonParser::getString(body, "date")
                );
                int id = m_db.insertNutrition(n);
                if (id < 0) throw runtime_error("DB insert failed");
                json(res, n.toJson(), 201);
            } catch (const exception& e) {
                json(res, JsonBuilder::error(e.what()), 400);
            }
        });

        // GET /api/nutrition/daily/:userId/:date
        m_srv.Get(R"(/api/nutrition/daily/(\d+)/(.+))", [this](const httplib::Request& req, httplib::Response& res) {
            int userId = stoi(req.matches[1]);
            string date = req.matches[2];
            json(res, m_db.getDailyNutrition(userId, date));
        });
    }

    // ── Routes: Progress ─────────────────────────────────────────
    void setupProgressRoutes() {
        // POST /api/progress
        m_srv.Post("/api/progress", [this](const httplib::Request& req, httplib::Response& res) {
            try {
                const string& body = req.body;
                ProgressEntry p(
                    JsonParser::getInt(body, "userId"),
                    JsonParser::getString(body, "date"),
                    JsonParser::getDouble(body, "weightKg"),
                    JsonParser::getDouble(body, "bodyFatPct"),
                    JsonParser::getInt(body, "sleepHours"),
                    JsonParser::getInt(body, "waterMl"),
                    JsonParser::getInt(body, "moodScore"),
                    JsonParser::getInt(body, "energyScore"),
                    JsonParser::getInt(body, "steps")
                );
                int id = m_db.upsertProgress(p);
                if (id < 0) throw runtime_error("DB insert failed");
                json(res, p.toJson(), 201);
            } catch (const exception& e) {
                json(res, JsonBuilder::error(e.what()), 400);
            }
        });

        // GET /api/progress/:userId?days=30
        m_srv.Get(R"(/api/progress/(\d+))", [this](const httplib::Request& req, httplib::Response& res) {
            int userId = stoi(req.matches[1]);
            int days   = 30;
            if (req.has_param("days")) days = stoi(req.get_param_value("days"));
            auto history = m_db.getProgressHistory(userId, days);
            json(res, JsonBuilder::arr(history));
        });
    }

    // ── CORS Preflight ───────────────────────────────────────────
    void setupCORSOptions() {
        m_srv.Options(".*", [this](const httplib::Request&, httplib::Response& res) {
            addCORS(res);
            res.status = 204;
        });
    }

public:
    FitForgeAPIServer(DatabaseManager& db, int port = 3000)
        : m_db(db), m_port(port) {}

    void start() {
        setupCORSOptions();
        setupHealthRoute();
        setupUserRoutes();
        setupWorkoutRoutes();
        setupNutritionRoutes();
        setupProgressRoutes();

        cout << "\n╔═══════════════════════════════════════╗\n";
        cout << "║  FitForge Backend started!            ║\n";
        cout << "║  http://localhost:" << m_port << "              ║\n";
        cout << "╚═══════════════════════════════════════╝\n\n";
        cout << "Endpoints:\n";
        cout << "  GET    /health\n";
        cout << "  GET    /api/users\n";
        cout << "  POST   /api/users\n";
        cout << "  GET    /api/users/:id\n";
        cout << "  GET    /api/users/:id/stats\n";
        cout << "  PUT    /api/users/:id/weight\n";
        cout << "  PUT    /api/users/:id/streak\n";
        cout << "  POST   /api/workouts\n";
        cout << "  GET    /api/workouts/user/:userId\n";
        cout << "  POST   /api/nutrition\n";
        cout << "  GET    /api/nutrition/daily/:userId/:date\n";
        cout << "  POST   /api/progress\n";
        cout << "  GET    /api/progress/:userId?days=30\n\n";

        m_srv.listen("0.0.0.0", m_port);
    }

    void stop() { m_srv.stop(); }
};


// ╔══════════════════════════════════════════════════════════════════╗
// ║  SECTION 10: MAIN ENTRY POINT                                   ║
// ╚══════════════════════════════════════════════════════════════════╝

int main(int argc, char* argv[]) {
    cout << "FitForge AI Backend — C++ + SQLite3\n\n";

    int port = 3000;
    if (argc > 1) port = atoi(argv[1]);

    // Init DB (singleton)
    DatabaseManager& db = DatabaseManager::getInstance();
    if (!db.open("fitforge.db")) {
        cerr << "Fatal: Cannot open database!\n";
        return 1;
    }

    // Demo: seed one user if DB is empty
    auto users = db.getAllUsers();
    if (users.empty()) {
        cout << "[Demo] Seeding demo user...\n";
        User demo("Alex Johnson", 27, "Male", 74.5, 178.0, "Fat Loss");
        int id = db.insertUser(demo);
        demo.setId(id);

        // Log a strength workout
        StrengthWorkout sw(id, "Bench Press", 45, 4, 8, 80.0);
        sw.calculateCalories(74.5);
        db.insertWorkout(sw);

        // Log a cardio workout
        CardioWorkout cw(id, "Morning Run", 30, 5.0, 10.0, 155);
        cw.calculateCalories(74.5);
        db.insertWorkout(cw);

        // Log nutrition
        NutritionLog breakfast(id, "Oatmeal + Banana", "Breakfast", 420, 15, 75, 8);
        db.insertNutrition(breakfast);

        // Log progress
        ProgressEntry p(id, currentDate(), 74.5, 18.2, 7, 2500, 7, 8, 8200);
        db.upsertProgress(p);

        cout << "[Demo] Seeded user ID=" << id << "\n";
    }

    // Start server
    FitForgeAPIServer server(db, port);
    server.start();

    return 0;
}
