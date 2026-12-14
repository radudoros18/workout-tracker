// English or Romanian. English is the source text: t('Add set') gives the Romanian when Romanian is on.
let lang = 'en';
export const setLang = l => { lang = l; };
export const getLang = () => lang;

/** Text in the current language; {0}, {1} … are filled in from args. */
export function t(text, ...args) {
  const s = (lang === 'ro' && RO[text]) || text;
  return args.length ? s.replace(/\{(\d)\}/g, (_, i) => args[i]) : s;
}

/** Built-in exercise and workout names are stored in English (as on Android) and shown in Romanian when it is on. */
export const tn = name => (lang === 'ro' && NAMES[name]) || name;
/** A name in both languages, so a custom exercise can't copy a built-in one. */
export const nameVariants = name => (NAMES[name] ? [name, NAMES[name]] : [name]);

const roPlural = new Intl.PluralRules('ro');
const COUNTS = {
  en: { set: ['{0} set', '{0} sets'], exercise: ['{0} exercise', '{0} exercises'] },
  ro: { set: ['{0} set', '{0} seturi', '{0} de seturi'], exercise: ['{0} exercițiu', '{0} exerciții', '{0} de exerciții'] },
};
/** "1 set", "3 sets"; in Romanian "1 set", "3 seturi", "20 de seturi". */
export function count(n, word) {
  const i = lang === 'ro' ? ({ one: 0, few: 1 }[roPlural.select(n)] ?? 2) : n === 1 ? 0 : 1;
  return COUNTS[lang][word][i].replace('{0}', n);
}

export const RO = {
  // Muscle groups and workout types
  'Chest': 'Piept', 'Back': 'Spate', 'Shoulders': 'Umeri', 'Biceps': 'Biceps', 'Triceps': 'Triceps',
  'Forearms': 'Antebrațe', 'Core': 'Abdomen', 'Quads': 'Cvadriceps', 'Hamstrings': 'Femurali', 'Glutes': 'Fesieri',
  'Calves': 'Gambe', 'Full body': 'Tot corpul', 'Other': 'Altele',
  'Push': 'Împingere', 'Pull': 'Tracțiune', 'Legs': 'Picioare',

  // Tabs and bars
  'Workout tracker': 'Jurnal de antrenament',
  'Today': 'Azi', 'Program': 'Program', 'Exercises': 'Exerciții', 'History': 'Istoric', 'Workout': 'Antrenament',
  'Sections': 'Secțiuni', 'Go back': 'Înapoi', 'Settings': 'Setări', 'More options': 'Mai multe opțiuni',
  'Something went wrong': 'Ceva n-a mers bine', 'Not found': 'Pagina nu există',
  'Cancel': 'Anulează', 'Save': 'Salvează', 'Edit': 'Editează', 'Delete': 'Șterge', 'Remove': 'Scoate',
  'Move up': 'Mută mai sus', 'Move down': 'Mută mai jos', "Couldn't save: {0}": 'Nu s-a putut salva: {0}',

  // Today
  'Up next': 'Urmează', 'about {0} min': 'cam {0} min', 'Start {0}': 'Începe {0}',
  'Your program is empty. Add a workout on the Program tab, or start an empty one.': 'Programul tău e gol. Adaugă un antrenament în fila Program sau începe unul liber.',
  'Last: {0}, {1}': 'Ultimul: {0}, {1}', 'Or pick another': 'Sau alege altul', 'Add exercises as you go': 'Adaugi exercițiile pe parcurs',

  // Workout
  '{0} of {1} · {2} min': '{0} din {1} · {2} min',
  'No sets are ticked, so nothing will be saved.': 'Niciun set nu e bifat, deci nu se salvează nimic.',
  "{0} is not ticked and won't be saved.": '{0} nu e bifat și nu se salvează.',
  "{0} are not ticked and won't be saved.": '{0} nu sunt bifate și nu se salvează.',
  '{0} will be saved.': 'Se salvează {0}.',
  'Finish workout?': 'Termini antrenamentul?', 'Finish': 'Termină',
  'Discard this workout?': 'Renunți la acest antrenament?', 'Nothing from it will be saved.': 'Nu se salvează nimic din el.',
  'Discard': 'Renunță', 'Discard workout': 'Renunță la antrenament',
  'No exercises yet. Add one below.': 'Încă nu ai exerciții. Adaugă unul mai jos.',
  'Add exercise': 'Adaugă exercițiu', 'Notes': 'Notițe', 'Show how to do {0}': 'Arată cum se face {0}',
  '{0} reps · rest {1}': '{0} repetări · pauză {1}', 'Remove exercise': 'Scoate exercițiul', 'Last time: {0}': 'Data trecută: {0}',
  'Add set': 'Adaugă set', 'Remove set': 'Scoate un set', 'reps': 'rep.',
  '{0} set {1} weight': '{0}, setul {1}, greutate', '{0} set {1} reps': '{0}, setul {1}, repetări',
  'Undo {0} set {1}': 'Anulează {0}, setul {1}', 'Log {0} set {1}': 'Bifează {0}, setul {1}',
  'Rest': 'Pauză', 'Skip': 'Omite', 'Rest is over': 'Pauza s-a terminat',

  // Exercises
  'Search': 'Caută', 'Muscle group': 'Grupă musculară', 'All': 'Toate', 'Custom': 'Propriu',
  'No exercises match.': 'Niciun exercițiu nu se potrivește.', 'New exercise': 'Exercițiu nou', 'Edit exercise': 'Editează exercițiul',
  'Progress': 'Progres', 'Start': 'Început', 'End': 'Sfârșit', 'Your picture': 'Poza ta',
  'No demo yet. Edit the exercise to add a picture or GIF.': 'Încă nu are demonstrație. Editează exercițiul ca să adaugi o poză sau un GIF.',
  'Not done yet. Your best set from each workout will show here.': 'Încă nu l-ai făcut. Cel mai bun set din fiecare antrenament apare aici.',
  'Name': 'Nume', 'Picture or animation': 'Poză sau animație',
  'A photo, GIF or animated WebP from your phone.': 'O fotografie, un GIF sau un WebP animat din telefon.',
  'Choose': 'Alege', 'Remove picture': 'Scoate poza',
  'Give it a name': 'Dă-i un nume', 'Pick a muscle group': 'Alege o grupă musculară',
  'An exercise with this name already exists': 'Există deja un exercițiu cu acest nume',
  'The picture is larger than 15 MB.': 'Poza are peste 15 MB.', "Couldn't save the picture: {0}": 'Poza nu s-a putut salva: {0}',
  "It's in your history, so it can't be deleted.": 'Apare în istoricul tău, deci nu poate fi șters.',
  'Delete {0}?': 'Ștergi {0}?', 'It is also removed from your program.': 'Va fi scos și din programul tău.',

  // Program
  'Today suggests these in order.': 'Pagina Azi ți le propune pe rând.', 'No workouts yet.': 'Încă nu ai antrenamente.',
  'Move {0} up': 'Mută {0} mai sus', 'Move {0} down': 'Mută {0} mai jos', 'New workout': 'Antrenament nou',
  'Edit workout': 'Editează antrenamentul', 'Type': 'Tip', 'Sets': 'Seturi', 'Reps': 'Repetări', 'Rest (s)': 'Pauză (s)',
  'Add at least one exercise': 'Adaugă cel puțin un exercițiu', 'Its history stays.': 'Istoricul lui rămâne.',

  // History
  'Finished workouts show up here.': 'Antrenamentele terminate apar aici.',
  'Delete this workout from history?': 'Ștergi acest antrenament din istoric?', "This can't be undone.": 'Nu se mai poate anula.',

  // Settings
  'Units': 'Unități', 'New workouts use this unit. Past workouts keep theirs.': 'Antrenamentele noi folosesc această unitate. Cele vechi o păstrează pe a lor.',
  'Theme': 'Temă', 'System': 'Sistem', 'Light': 'Luminoasă', 'Dark': 'Întunecată', 'Language': 'Limbă', 'Phone': 'Telefon',
  'Backup': 'Copie de rezervă',
  'Saves everything as one file. Pictures are not inside it. The Android app reads the same file.': 'Salvează totul într-un singur fișier, fără poze. Aplicația de Android citește același fișier.',
  'Export': 'Exportă', 'Import': 'Importă', 'Backup saved': 'Copia de rezervă a fost salvată', 'Backup restored': 'Copia de rezervă a fost restaurată',
  'Replace all your data?': 'Înlocuiești toate datele?', 'Everything in the app is replaced with the backup.': 'Tot ce e în aplicație se înlocuiește cu copia de rezervă.',
  'This app works offline. Nothing leaves your phone. Exercise demos are drawn by the app. On iPhone: Share → Add to Home Screen to install it.': 'Aplicația merge și fără internet. Nimic nu pleacă de pe telefonul tău. Demonstrațiile exercițiilor sunt desenate de aplicație. Pe iPhone o instalezi din meniul de partajare din Safari, adăugând-o pe ecranul principal.',
  "This browser can't store data here ({0}). In Safari, turn off Private Browsing.": 'Acest browser nu poate salva date aici ({0}). În Safari, oprește navigarea privată.',

  // Backup check messages (from logic.js)
  'This file is not a workout tracker backup.': 'Acest fișier nu e o copie de rezervă a aplicației.',
  'This backup was made by a newer version of the app.': 'Copia de rezervă a fost făcută de o versiune mai nouă a aplicației.',
  'The backup has an exercise without a name.': 'Copia de rezervă are un exercițiu fără nume.',
  "The backup's program is incomplete.": 'Programul din copia de rezervă e incomplet.',
  "The backup's history is incomplete.": 'Istoricul din copia de rezervă e incomplet.',
  'The backup has more than one running workout.': 'Copia de rezervă are mai multe antrenamente în desfășurare.',
};

export const NAMES = {
  'Barbell bench press': 'Împins cu bara la piept',
  'Overhead press': 'Împins cu bara deasupra capului',
  'Incline dumbbell press': 'Împins cu gantere pe bancă înclinată',
  'Cable lateral raise': 'Ridicări laterale la cablu',
  'Triceps rope pushdown': 'Extensii triceps la scripete cu frânghie',
  'Overhead cable triceps extension': 'Extensii triceps la cablu deasupra capului',
  'Barbell row': 'Ramat cu bara',
  'Pull-up': 'Tracțiuni la bară',
  'Seated cable row': 'Ramat la cablu din șezut',
  'Face pull': 'Face pull la cablu',
  'Barbell curl': 'Flexii biceps cu bara',
  'Hammer curl': 'Flexii ciocan cu gantere',
  'Back squat': 'Genuflexiuni cu bara pe spate',
  'Romanian deadlift': 'Îndreptări românești',
  'Leg press': 'Presă pentru picioare',
  'Lying leg curl': 'Flexii femurale culcat',
  'Standing calf raise': 'Ridicări pe vârfuri din picioare',
  'Incline barbell press': 'Împins cu bara pe bancă înclinată',
  'Seated dumbbell shoulder press': 'Împins cu gantere pentru umeri, din șezut',
  'Weighted dip': 'Flotări la paralele cu greutate',
  'Cable fly': 'Fluturări la cablu',
  'Dumbbell lateral raise': 'Ridicări laterale cu gantere',
  'EZ-bar skull crusher': 'Extensii triceps culcat cu bara EZ',
  'Lat pulldown': 'Tracțiuni la helcometru',
  'Chest-supported dumbbell row': 'Ramat cu gantere, cu pieptul sprijinit',
  'Single-arm cable row': 'Ramat la cablu cu o mână',
  'Reverse pec deck': 'Fluturări inverse la aparat',
  'Incline dumbbell curl': 'Flexii biceps cu gantere pe bancă înclinată',
  'Cable curl': 'Flexii biceps la cablu',
  'Hack squat': 'Genuflexiuni la aparatul hack',
  'Barbell hip thrust': 'Hip thrust cu bara',
  'Bulgarian split squat': 'Fandări bulgărești',
  'Leg extension': 'Extensii pentru cvadriceps',
  'Seated leg curl': 'Flexii femurale din șezut',
  'Seated calf raise': 'Ridicări pe vârfuri din șezut',
  'Push A': 'Împingere A', 'Pull A': 'Tracțiune A', 'Legs A': 'Picioare A',
  'Push B': 'Împingere B', 'Pull B': 'Tracțiune B', 'Legs B': 'Picioare B',
  'Empty workout': 'Antrenament liber',
};
