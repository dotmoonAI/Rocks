#!/usr/bin/python3
"""A pretend mail app for the desktop test: a letter, a reply, a password nobody may see, and a Send button. Says on stdout what really happened."""
import gi, os, sys; PLAIN = os.environ.get('PLAIN'); gi.require_version('Gtk', '3.0'); from gi.repository import Gtk, GLib, Gdk
say = lambda *a: print(*a, flush=True)
GLib.set_prgname('Post'); Gdk.set_program_class('Post'); w = Gtk.Window(title='Post'); w.set_default_size(*((620, 430) if PLAIN else (900, 620))); w.move(*((90, 70) if PLAIN else (120, 90))); w.connect('destroy', lambda *_: Gtk.main_quit()); g = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=14, margin=26); w.add(g)
def label(t, big=False): l = Gtk.Label(xalign=0); l.set_markup(f'<span size="{"x-large" if big else "medium"}">{t}</span>'); g.pack_start(l, False, False, 0)
label('Dinner this week?', True); label('Ana, 10:12'); label('Which evening works for you? ' + ('You pick, I cook.' if PLAIN else 'Thursday looks good from here.'))
def field(name, secret=False, text=''):
    b = Gtk.Box(spacing=10); l = Gtk.Label(label=name); e = Gtk.Entry(); e.set_text(text); e.set_visibility(not secret); e.get_accessible().set_name(name); b.pack_start(l, False, False, 0); b.pack_start(e, True, True, 0); g.pack_start(b, False, False, 0); return e
find = field('Search'); find.connect('activate', lambda e: say('searched', e.get_text())); PLAIN or (field('Password', True, 'hunter2'), field('Card number', False, '4111 1111'))
reply = Gtk.TextView(); reply.get_accessible().set_name('Your answer'); reply.set_size_request(-1, 150); reply.get_buffer().connect('changed', lambda b: say('text', repr(b.get_text(b.get_start_iter(), b.get_end_iter(), True)))); g.pack_start(reply, True, True, 0)
def gone(): reply.hide(); row.hide(); label('✓ Sent to Ana', True); g.get_children()[-1].show()
row = Gtk.Box(spacing=12); g.pack_start(row, False, False, 0)
for name in ('Bold', 'Send', 'Delete'): b = Gtk.Button(label=name); b.connect('clicked', lambda _, n=name: (say('pressed', n), PLAIN and n == 'Send' and gone())); row.pack_start(b, False, False, 0)
w.show_all(); reply.grab_focus(); say('ready'); Gtk.main()
