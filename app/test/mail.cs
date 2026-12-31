// The pretend mail app of the desktop test, on Windows: csc /target:winexe /out:Post.exe mail.cs. Says on stdout what really happened.
using System; using System.Drawing; using System.Windows.Forms;
static class Post {
  static void Say(string t) { Console.Out.WriteLine(t); Console.Out.Flush(); }
  [STAThread] static void Main() {
    Application.EnableVisualStyles(); var w = new Form { Text = "Post", StartPosition = FormStartPosition.Manual, Location = new Point(120, 90), ClientSize = new Size(900, 620), BackColor = Color.White, Font = new Font("Segoe UI", 11) };
    Action<string, int, int> label = (t, x, y) => w.Controls.Add(new Label { Text = t, Location = new Point(x, y), AutoSize = true });
    Action<string, int, string, bool> field = (n, y, v, hide) => { label(n, 26, y + 4); w.Controls.Add(new TextBox { Location = new Point(160, y), Width = 710, Text = v, AccessibleName = n, UseSystemPasswordChar = hide }); };
    label("Dinner this week?", 26, 24); label("Ana, 10:12", 26, 56); label("Which evening works for you? Thursday looks good from here.", 26, 88); field("Search", 126, "", false); field("Password", 170, "hunter2", true); field("Card number", 214, "4111 1111", false);
    var r = new TextBox { Location = new Point(26, 262), Size = new Size(844, 280), Multiline = true, AcceptsReturn = true, AccessibleName = "Your answer" }; r.TextChanged += (s, e) => Say("text '" + r.Text.Replace("\r\n", "\\n") + "'"); w.Controls.Add(r);
    var at = 26; foreach (var n in new[] { "Bold", "Send", "Delete" }) { var name = n; var b = new Button { Text = n, Location = new Point(at, 560), Size = new Size(92, 38) }; b.Click += (s, e) => Say("pressed " + name); w.Controls.Add(b); at += 106; }
    w.Shown += (s, e) => { w.Activate(); Say("ready"); }; Application.Run(w);
  }
}
