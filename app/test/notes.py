#!/usr/bin/python3
"""A small notes window for the desktop test, next to the pretend mail app: notes.py file."""
import gi, os, sys; gi.require_version('Gtk', '3.0'); from gi.repository import Gtk, GLib, Gdk, Pango
name = os.path.basename(sys.argv[1]).rsplit('.', 1)[0]; GLib.set_prgname('Notes'); Gdk.set_program_class('Notes'); w = Gtk.Window(title=name); w.set_default_size(540, 360); w.move(700, 470); w.connect('destroy', lambda *_: Gtk.main_quit())
t = Gtk.TextView(left_margin=30, right_margin=26, top_margin=26, pixels_below_lines=9, wrap_mode=Gtk.WrapMode.WORD); t.get_accessible().set_name('Note'); t.modify_font(Pango.FontDescription('Inter 12')); t.get_buffer().set_text(open(sys.argv[1]).read().strip()); w.add(t); w.show_all(); Gtk.main()
