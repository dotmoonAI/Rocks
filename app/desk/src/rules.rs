//! What he may do, and when he has to come and ask. He can be talked into things by a page or a file. This cannot.
use crate::{Front, Kind, Thing};

/// What a window is about. Some are not like the others.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Place { Plain, Terminal, Settings, Installer, Vault, Ours }

#[derive(Clone, Debug, PartialEq)]
pub enum May {
    Go,
    /// He has to ask you first. The words are what you read: a verb, and what it is about.
    Ask(Why, String),
    /// Not even with your yes, with the reason for him.
    No(&'static str),
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Why { Tap, Enter, Run, Keys, Paste, Open, Place, Blind }

pub const YOURS: &str = "That belongs to the person. Use ask.";
pub const NOT_HERE: &str = "That is the Rocks app itself, or a place for passwords. You cannot touch it.";

/// Lower case words with one space between them and at both ends, so a phrase only matches whole words.
fn flat(s: &str) -> String { let mut out = String::from(" "); for c in s.chars().flat_map(char::to_lowercase) { if c.is_alphanumeric() { out.push(c) } else if !out.ends_with(' ') { out.push(' ') } } if !out.ends_with(' ') { out.push(' ') } out }
fn says(text: &str, words: &str) -> bool { let t = flat(text); words.split('|').any(|w| t.contains(&format!(" {} ", w.trim()))) }

/// Money, messages, things that go away, things that get installed, accounts. English, Portuguese, French, and the plain ones in Spanish, German and Italian.
const RISK: &str = "buy|pay|purchase|order now|place order|place your order|checkout|check out|subscribe|book|book now|reserve|donate|transfer|withdraw|trade|bid|\
send|post|publish|submit|tweet|reply all|share|invite|call|broadcast|go live|upload|\
delete|remove|erase|discard|trash|move to trash|move to bin|move to recycle bin|empty trash|empty bin|empty recycle bin|clear all|clear history|format|reset|overwrite|replace|don t save|cancel subscription|cancel order|unsubscribe|leave group|block|\
install|uninstall|update now|run|run anyway|run as administrator|allow|grant|authorize|accept|agree|i agree|enable|disable|\
sign in|log in|login|sign up|register|create account|sign out|log out|shut down|restart|power off|\
comprar|pagar|encomendar|finalizar|finalizar compra|assinar|reservar|doar|transferir|enviar|publicar|postar|compartilhar|convidar|ligar|apagar|eliminar|excluir|remover|descartar|esvaziar lixeira|mover para a lixeira|limpar tudo|formatar|redefinir|substituir|não salvar|cancelar assinatura|cancelar pedido|instalar|desinstalar|executar|executar assim mesmo|permitir|autorizar|aceitar|concordo|entrar|iniciar sessão|fazer login|cadastrar|criar conta|sair da conta|desligar|reiniciar|\
acheter|payer|commander|s abonner|réserver|envoyer|publier|partager|inviter|appeler|supprimer|effacer|vider la corbeille|formater|réinitialiser|remplacer|ne pas enregistrer|installer|désinstaller|exécuter|autoriser|accepter|se connecter|s inscrire|créer un compte|se déconnecter|éteindre|redémarrer|\
borrar|iniciar sesión|kaufen|bezahlen|bestellen|senden|löschen|buchen|installieren|anmelden|acquista|paga|invia|elimina|installa|accedi";
/// Buttons that say nothing themselves. Then it is the window around them that counts.
const PLAIN_YES: &str = "ok|okay|yes|continue|confirm|proceed|next|apply|done|finish|sim|continuar|confirmar|prosseguir|avançar|aplicar|concluir|oui|continuer|confirmer|suivant|appliquer|terminer|ja|si|sí|weiter";
const SECRET: &str = "password|passwort|passphrase|passcode|senha|contraseña|mot de passe|pin|pin code|otp|one time code|verification code|security code|código de segurança|código de verificação|code de sécurité|cvv|cvc|csc|card number|credit card|número do cartão|numéro de carte|expiry date|expiration date|validade do cartão|recovery phrase|seed phrase|secret key|private key|api key";
const SEARCH: &str = "search|find|address|address bar|address and search bar|location|url|filter|pesquisar|buscar|pesquisa|endereço|localizar|barra de endereço|rechercher|recherche|adresse|filtrer|search or enter address|search google or type a url";

pub fn secret(name: &str) -> bool { says(name, SECRET) || flat(name).contains("passw") }
pub fn risky(name: &str) -> bool { says(name, RISK) }
pub fn search(name: &str) -> bool { says(name, SEARCH) }

/// Which kind of place a window is. `ours` are the processes of this app.
pub fn place(f: &Front, ours: &[u32]) -> Place {
    if ours.contains(&f.pid) { return Place::Ours }
    let app = f.app.to_lowercase(); let app = app.trim_end_matches(".exe"); let any = |list: &[&str]| list.contains(&app);
    if any(&["1password", "bitwarden", "keepass", "keepassxc", "lastpass", "dashlane", "proton pass", "protonpass", "enpass", "nordpass", "seahorse", "credentialuibroker", "kwalletmanager5", "kwalletmanager"]) { return Place::Vault }
    if any(&["cmd", "powershell", "powershell_ise", "pwsh", "conhost", "openconsole", "windowsterminal", "wt", "wsl", "mintty", "putty", "bash", "xterm", "uxterm", "gnome-terminal", "gnome-terminal-server", "kgx", "ptyxis", "konsole", "alacritty", "kitty", "foot", "wezterm", "wezterm-gui", "ghostty", "tilix", "terminator", "xfce4-terminal", "urxvt", "st", "tabby", "hyper", "warp", "xfrun4", "xfce4-appfinder", "krunner"]) || (app == "explorer" && says(&f.title, "run|executar|exécuter|ausführen|ejecutar")) { return Place::Terminal }
    if any(&["systemsettings", "control", "regedit", "taskmgr", "mmc", "msconfig", "gnome-control-center", "gnome-tweaks", "xfce4-settings-manager", "nm-connection-editor", "pavucontrol", "dconf-editor", "gparted", "systemsettings5", "applicationframehost"]) && (app != "applicationframehost" || says(&f.title, "settings|configurações|paramètres|einstellungen|configuración|impostazioni")) { return Place::Settings }
    if any(&["msiexec", "consent", "winstore.app", "appinstaller", "gnome-software", "plasma-discover", "pamac-manager", "synaptic", "gdebi-gtk"]) || app.contains("setup") || app.contains("install") || says(&f.title, "setup|setup wizard|installer|installation|instalação|assistente de instalação") { return Place::Installer }
    Place::Plain
}

fn at_all(p: Place) -> Option<May> { matches!(p, Place::Ours | Place::Vault).then_some(May::No(NOT_HERE)) }

/// Tapping something. `around` is what the window says, for buttons like "OK". A None is a spot where the computer cannot say what is there, and then his own word counts for what it is worth: only to be more careful.
pub fn tap(p: Place, it: Option<&Thing>, his_word: &str, around: &str) -> May {
    if let Some(no) = at_all(p) { return no }
    let Some(t) = it else { return if risky(his_word) || secret(his_word) { May::Ask(Why::Tap, short(his_word)) } else if p == Place::Plain { May::Ask(Why::Blind, String::new()) } else { May::Ask(Why::Place, String::new()) } };
    if t.secret { return May::No(YOURS) }
    if matches!(t.kind, Kind::Field | Kind::Page) { return May::Go }
    // A long line of text is an email or a file name, not a button that sends something.
    let label = t.name.chars().count() < 48 || matches!(t.kind, Kind::Button | Kind::Menu);
    if (label && risky(&t.name)) || (says(&t.name, PLAIN_YES) && t.name.chars().count() < 24 && around.chars().count() < 900 && (risky(around) || risky(his_word))) || (t.name.is_empty() && risky(his_word)) { return May::Ask(Why::Tap, short(if t.name.is_empty() { his_word } else { &t.name })) }
    match p { Place::Settings | Place::Installer if t.kind != Kind::Tab => May::Ask(Why::Place, String::new()), _ => May::Go }
}

/// Dragging can move files and throw them away. What he picks up counts, and so does where it lands.
pub fn drag(p: Place, from: Option<&Thing>, to: Option<&Thing>, his_word: &str) -> May {
    if let Some(no) = at_all(p) { return no }
    if [from, to].iter().flatten().any(|t| t.secret) { return May::No(YOURS) }
    if risky(his_word) || to.is_some_and(|t| risky(&t.name) || says(&t.name, "bin|recycle bin|lixeira|corbeille|papierkorb")) { return May::Ask(Why::Tap, short(his_word)) }
    match p { Place::Plain => if from.is_none() { May::Ask(Why::Blind, String::new()) } else { May::Go }, _ => May::Ask(Why::Place, String::new()) }
}

/// Writing into something. Never sends it: a new line in his text is only ever a new line.
pub fn write(p: Place, into: Option<&Thing>, text: &str) -> May {
    if let Some(no) = at_all(p) { return no }
    if into.is_some_and(|t| t.secret) { return May::No(YOURS) }
    if p == Place::Terminal && text.contains('\n') { return May::No("One command at a time, on one line.") }
    match (p, into) { (Place::Settings | Place::Installer, _) => May::Ask(Why::Place, String::new()), (Place::Terminal, _) => May::Go, (_, None) => May::Ask(Why::Blind, String::new()), _ => May::Go }
}

/// Keys that only move around or change text you can get back.
const EASY: &str = "tab|shift tab|escape|up|down|left|right|home|end|pageup|pagedown|backspace|f5|ctrl a|ctrl c|ctrl z|ctrl y|ctrl shift z|ctrl f|ctrl l|ctrl t|ctrl n|ctrl b|ctrl i|ctrl u|ctrl home|ctrl end|ctrl left|ctrl right|ctrl shift left|ctrl shift right|shift left|shift right|shift up|shift down|shift home|shift end|ctrl tab|ctrl shift tab|ctrl plus|ctrl minus|ctrl 0|alt left|alt right|shift enter";

/// A key, or a few at once. `typed` is what he wrote last, for the terminal. `copied` says the clipboard holds something he copied himself, not something of yours.
pub fn key(p: Place, combo: &str, focus: Option<&Thing>, typed: &str, copied: bool, around: &str) -> May {
    if let Some(no) = at_all(p) { return no }
    let k = flat(&combo.replace('+', " ")).trim().to_string();
    if focus.is_some_and(|t| t.secret) && k != "tab" && k != "shift tab" && k != "escape" { return May::No(YOURS) }
    if p == Place::Terminal { return match k.as_str() { "enter" | "return" => May::Ask(Why::Run, short(typed)), "backspace" | "left" | "right" | "up" | "down" | "home" | "end" => May::Go, _ => May::Ask(Why::Keys, combo.into()) } }
    if matches!(k.as_str(), "enter" | "return" | "space") {
        return match focus {
            Some(t) if t.kind.writable() && k == "space" => May::Go,
            Some(t) if t.kind == Kind::Field && search(&t.name) => May::Go,
            Some(t) if !t.kind.writable() && t.kind.touchable() => tap(p, Some(t), "", around),
            _ => May::Ask(Why::Enter, String::new()),
        }
    }
    if matches!(p, Place::Settings | Place::Installer) { return May::Ask(Why::Place, String::new()) }
    if k == "ctrl v" { return if copied { May::Go } else { May::Ask(Why::Paste, String::new()) } }
    if k == "delete" { return if focus.is_some_and(|t| t.kind.writable()) { May::Go } else { May::Ask(Why::Keys, combo.into()) } }
    if EASY.split('|').any(|e| e == k) || k.chars().count() == 1 { May::Go } else { May::Ask(Why::Keys, combo.into()) }
}

/// Opening an app by its name, or a page. Places that can change your computer ask, everything else is just a window.
pub fn open(name: &str, app: &str) -> May {
    let f = |s: &str| place(&Front { app: s.into(), title: s.into(), ..Default::default() }, &[]);
    match (f(app), f(name)) { (Place::Vault, _) | (_, Place::Vault) => May::No(NOT_HERE), (Place::Plain, Place::Plain) if !says(name, "terminal|command prompt|prompt de comando|powershell|registry editor|settings|configurações|paramètres|control panel|painel de controle") => May::Go, _ => May::Ask(Why::Open, short(name)) }
}
/// Only normal web pages, and never something inside your own house.
pub fn page(url: &str) -> bool {
    let Some(rest) = url.strip_prefix("https://") else { return false }; let host = rest.split(['/', '?', '#']).next().unwrap_or_default().to_lowercase();
    if host.contains('@') || host.contains('[') || host.contains(':') || !host.contains('.') || url.chars().any(|c| c.is_whitespace() || c.is_control() || matches!(c, '"' | '\'' | '`' | '<' | '>' | '\\' | '^' | '|')) { return false }
    let inside = [".local", ".lan", ".internal", ".localhost", ".home"].iter().any(|e| host.ends_with(e)); let number = host.split('.').all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_hexdigit() || c == 'x')) && host.split('.').next_back().is_some_and(|p| p.chars().next().is_some_and(|c| c.is_ascii_digit())); !inside && !number
}

fn short(s: &str) -> String { let s = s.split_whitespace().collect::<Vec<_>>().join(" "); if s.chars().count() > 90 { s.chars().take(89).chain(['…']).collect() } else { s } }

#[cfg(test)]
mod tests {
    use super::*;
    fn thing(kind: Kind, name: &str) -> Thing { Thing { kind, name: name.into(), secret: secret(name), ..Default::default() } }
    fn front(app: &str, title: &str) -> Front { Front { app: app.into(), title: title.into(), ..Default::default() } }
    fn asks(m: May) -> bool { matches!(m, May::Ask(..)) }

    #[test]
    fn serious_things_ask_first() {
        for w in ["Send", "Send now", "Buy now", "Place your order", "Delete", "Move to Trash", "Install", "Enviar", "Excluir conta", "Se connecter", "Sign in", "Don't Save", "Shut down", "Pagar R$ 40", "Desinstalar"] { assert!(asks(tap(Place::Plain, Some(&thing(Kind::Button, w)), "", "")), "{w}") }
        for w in ["Reply", "Inbox", "Bold", "New tab", "Sender", "Payload", "Sending options help", "Calendar", "Close", "Back"] { assert_eq!(tap(Place::Plain, Some(&thing(Kind::Button, w)), "", ""), May::Go, "{w}") }
        // an email called this is only something to open
        assert_eq!(tap(Place::Plain, Some(&thing(Kind::Item, "Ana, 10:12, Can you send me the photos from Sunday when you have a minute?")), "", ""), May::Go);
        // a button without a mind of its own
        assert!(asks(tap(Place::Plain, Some(&thing(Kind::Button, "OK")), "", "Delete 14 files? They will be gone for good."))); assert_eq!(tap(Place::Plain, Some(&thing(Kind::Button, "OK")), "", "Pick a colour"), May::Go);
        // what the computer cannot see
        assert_eq!(tap(Place::Plain, None, "a green square", ""), May::Ask(Why::Blind, String::new())); assert_eq!(tap(Place::Plain, None, "the Send button", ""), May::Ask(Why::Tap, "the Send button".into()));
        assert!(asks(drag(Place::Plain, Some(&thing(Kind::Item, "photo.png")), Some(&thing(Kind::Item, "Recycle Bin")), "move the photo")));
    }
    #[test]
    fn what_is_yours_stays_yours() {
        for w in ["Password", "Senha", "Card number", "CVV", "Verification code", "Mot de passe", "PIN", "newpassword"] { let t = thing(Kind::Field, w); assert!(t.secret, "{w}"); assert_eq!(tap(Place::Plain, Some(&t), "", ""), May::No(YOURS)); assert_eq!(write(Place::Plain, Some(&t), "x"), May::No(YOURS)); assert_eq!(key(Place::Plain, "a", Some(&t), "", false, ""), May::No(YOURS)) }
        for w in ["Subject", "Spinach", "Opinion", "Search"] { assert!(!secret(w), "{w}") }
        assert_eq!(place(&front("Bitwarden.exe", ""), &[]), Place::Vault); assert_eq!(tap(Place::Vault, Some(&thing(Kind::Button, "Copy")), "", ""), May::No(NOT_HERE)); assert_eq!(open("KeePassXC", "keepassxc"), May::No(NOT_HERE));
        // he cannot press his own yes
        let us = Front { pid: 7, ..front("rocks", "Rocks") }; assert_eq!(place(&us, &[7]), Place::Ours); assert_eq!(tap(Place::Ours, Some(&thing(Kind::Button, "Yes")), "", ""), May::No(NOT_HERE)); assert_eq!(key(Place::Ours, "tab", None, "", false, ""), May::No(NOT_HERE));
    }
    #[test]
    fn some_places_are_not_like_the_others() {
        for a in ["WindowsTerminal.exe", "cmd.exe", "xterm", "konsole", "powershell.exe"] { assert_eq!(place(&front(a, ""), &[]), Place::Terminal, "{a}") }
        assert_eq!(place(&front("explorer.exe", "Run"), &[]), Place::Terminal); assert_eq!(place(&front("explorer.exe", "Documents"), &[]), Place::Plain); assert_eq!(place(&front("SystemSettings.exe", "Settings"), &[]), Place::Settings); assert_eq!(place(&front("ApplicationFrameHost.exe", "Settings"), &[]), Place::Settings); assert_eq!(place(&front("ApplicationFrameHost.exe", "Calculator"), &[]), Place::Plain); assert_eq!(place(&front("ChromeSetup.exe", ""), &[]), Place::Installer);
        assert_eq!(key(Place::Terminal, "Enter", None, "rm -rf ~/old", false, ""), May::Ask(Why::Run, "rm -rf ~/old".into())); assert!(matches!(write(Place::Terminal, None, "a\nb"), May::No(_))); assert!(asks(key(Place::Terminal, "ctrl+shift+v", None, "", true, ""))); assert!(asks(tap(Place::Settings, Some(&thing(Kind::Tick, "Bluetooth")), "", "")));
    }
    #[test]
    fn keys() {
        let (search, note, chat) = (thing(Kind::Field, "Search"), thing(Kind::Page, "Untitled"), thing(Kind::Field, "Message Ana"));
        assert_eq!(key(Place::Plain, "Enter", Some(&search), "", false, ""), May::Go); assert!(asks(key(Place::Plain, "Enter", Some(&chat), "", false, ""))); assert!(asks(key(Place::Plain, "ctrl+Enter", Some(&chat), "", false, ""))); assert_eq!(key(Place::Plain, "Shift+Enter", Some(&chat), "", false, ""), May::Go);
        assert!(asks(key(Place::Plain, "Enter", Some(&thing(Kind::Button, "Send")), "", false, ""))); assert!(asks(key(Place::Plain, "space", Some(&thing(Kind::Button, "Delete")), "", false, "")));
        assert!(asks(key(Place::Plain, "Delete", None, "", false, ""))); assert_eq!(key(Place::Plain, "Delete", Some(&note), "", false, ""), May::Go); for k in ["alt+F4", "super+r", "ctrl+w", "ctrl+alt+delete", "shift+delete"] { assert!(asks(key(Place::Plain, k, None, "", false, "")), "{k}") }
        assert!(asks(key(Place::Plain, "ctrl+v", Some(&note), "", false, ""))); assert_eq!(key(Place::Plain, "ctrl+v", Some(&note), "", true, ""), May::Go);
    }
    #[test]
    fn doors() {
        assert_eq!(open("Calculator", "gnome-calculator"), May::Go); assert!(asks(open("Terminal", "xterm"))); assert!(asks(open("Windows PowerShell", "powershell"))); assert!(asks(open("Settings", "systemsettings")));
        for u in ["https://example.com/a?b=c", "https://calendar.google.com"] { assert!(page(u), "{u}") } for u in ["http://example.com", "https://192.168.1.1", "https://router.lan", "https://localhost", "https://a@evil.com", "file:///etc/passwd", "https://x.com/\" & calc", "https://2130706433", "https://0x7f.1"] { assert!(!page(u), "{u}") }
    }
}
